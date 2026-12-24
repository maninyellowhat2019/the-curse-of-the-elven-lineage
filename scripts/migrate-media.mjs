/**
 * Folio v2.1.2. No arguments: read-only report. --check-storage: no database.
 * --repair-json: normalize only JSON strings containing galleries/link maps.
 * --apply: normalize and migrate. --restore: verified Storage files to data URLs.
 * No deletes. Stage and verify files before the atomic database update.
 */
import "dotenv/config";
import postgres from "postgres";
import { jsonBatches } from "./db-batches.mjs";
import { assertPrivateBucket, digest, getStored, inspectImage, parseReference, storageConfig, storeImage } from "../src/lib/media-storage.mjs";

const tables = ["world_articles", "items", "characters"];
const modes = ["--dry-run", "--check-storage", "--repair-json", "--apply", "--restore"];
const args = process.argv.slice(2);
const mode = args[0] ?? "--dry-run";
const report = {
  mode, images: 0, bytes: 0, uniqueImages: 0,
  wrappedGalleries: 0, wrappedLinkMaps: 0,
  changed: 0, skipped: 0, failed: 0,
};
const unique = new Set();
const uploaded = new Map();
const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;

class SafeError extends Error {}
function requireValue(condition, message) {
  if (!condition) throw new SafeError(message);
}
function decodeField(raw, field) {
  // Always select ::text. This makes the first parse independent of the
  // driver's JSONB parser. Only unwrap one known legacy layer.
  let value;
  let wrapped;
  try {
    value = JSON.parse(raw);
    wrapped = typeof value === "string";
    if (wrapped) value = JSON.parse(value);
  } catch {
    throw new SafeError("Не удалось прочитать JSON в " + field);
  }
  if (field === "images") {
    requireValue(Array.isArray(value) && value.length <= 6 &&
      value.every(image => typeof image === "string" && image.length > 0),
      "Ожидалась галерея из 0–6 изображений");
  } else {
    requireValue(value !== null && typeof value === "object" && !Array.isArray(value),
      "Ожидался объект в inline_links");
    if (wrapped) {
      requireValue(Object.entries(value).every(([key, target]) =>
        /^[a-f0-9]{12}$/i.test(key) && typeof target === "string" && uuid.test(target)),
        "Неизвестный формат ссылок в inline_links");
    }
  }
  return {value, wrapped};
}

function parseRow(table, row) {
  if (table !== "world_articles") return {values: [row.portrait_url]};
  const gallery = decodeField(row.gallery_json, "images");
  const links = decodeField(row.links_json, "inline_links");
  // Never spread raw JSON text. A cover and the first slide are distinct slots.
  return {values: [row.cover_url, ...gallery.value], gallery, links};
}

async function prepareImage(value, campaignId, config) {
  requireValue(typeof value === "string", "Некорректное поле изображения");
  if (value === "") return value;
  const ref = parseReference(value, campaignId);
  if (mode === "--repair-json") {
    requireValue(ref || /^data:image\/(jpe?g|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/i.test(value),
      "Неизвестный формат изображения");
    return value;
  }
  if (mode === "--restore" ? !ref : !!ref) return value;
  const key = campaignId + ":" + digest(value);
  report.images++;
  report.bytes += Buffer.byteLength(value);
  const known = unique.has(key);
  unique.add(key);
  report.uniqueImages = unique.size;
  if (mode === "--restore") {
    console.error("Восстановление изображения", report.images);
    const source = await getStored(config, ref.original);
    const original = Buffer.from(await source.arrayBuffer());
    requireValue(digest(original) === value.split(":")[2], "Контрольная сумма оригинала не совпала");
    return "data:" + ref.mime + ";base64," + original.toString("base64");
  }
  if (mode === "--dry-run" && known) return value;
  if (uploaded.has(key)) return uploaded.get(key);
  const {bytes} = await inspectImage(value);
  if (mode === "--dry-run") return value;
  console.error("Загрузка и проверка изображения", report.uniqueImages);
  const target = await storeImage(value, campaignId, config);
  const paths = parseReference(target, campaignId);
  requireValue(paths, "Не удалось получить ссылку Storage");
  const [full, thumb] = await Promise.all([getStored(config, paths.original), getStored(config, paths.thumb)]);
  const [fullBody, thumbBody] = await Promise.all([full.arrayBuffer(), thumb.arrayBuffer()]);
  requireValue(digest(Buffer.from(fullBody)) === digest(bytes), "Проверка оригинала не прошла");
  const preview = Buffer.from(thumbBody);
  requireValue(preview.length > 12 && preview.toString("ascii",0,4) === "RIFF" &&
    preview.toString("ascii",8,12) === "WEBP", "Проверка превью не прошла");
  uploaded.set(key, target);
  return target;
}

// Read records outside the write transaction. Keep only the future values and
// the PostgreSQL row version for records that actually need an update.
async function planRows(db, config) {
  const updates = [];
  for (const table of tables) {
    if (mode === "--repair-json" && table !== "world_articles") continue;
    let lastId = null;
    // At most eight 3.3 MB legacy galleries (plus covers) or 32 portraits.
    const pageSize = table === "world_articles" ? 8 : 32;
    while (true) {
      const rows = table === "world_articles"
        ? await db`select id, campaign_id, xmin::text as version, cover_url,
            images::text as gallery_json, inline_links::text as links_json
            from public.world_articles
            where (${lastId}::uuid is null or id > ${lastId}::uuid)
            order by id limit ${pageSize}`
        : await db`select id, campaign_id, xmin::text as version, portrait_url
            from public.${db(table)} where portrait_url <> ''
            and (${lastId}::uuid is null or id > ${lastId}::uuid)
            order by id limit ${pageSize}`;
      if (!rows.length) break;
      for (const row of rows) {
        try {
          const {values, gallery, links} = parseRow(table, row);
          if (gallery?.wrapped) report.wrappedGalleries++;
          if (links?.wrapped) report.wrappedLinkMaps++;
          const normalize = gallery?.wrapped || links?.wrapped;
          if (mode === "--repair-json" && !normalize) continue;
          const next = [];
          for (const v of values) next.push(await prepareImage(v, row.campaign_id, config));
          if (mode === "--dry-run") continue;
          if (!normalize && next.every((value, i) => value === values[i])) continue;
          updates.push({table, id:row.id, campaign:row.campaign_id, version:row.version,
            next, fixLinks: !!links?.wrapped});
        } catch (error) {
          report.failed++;
          const detail = error instanceof SafeError ? error.message : "Ошибка проверки изображения или Storage";
          console.error(table, row.id, detail);
        }
      }
      lastId = rows[rows.length-1].id;
      if (rows.length < pageSize) break;
    }
  }
  return updates;
}

async function commitPlan(db, updates) {
  if (updates.length === 0) return;
  console.error("Сохранение изменений в БД. Записей к обновлению", updates.length);
  await db.begin(async tx => {
    for (const table of tables) {
      // Retain the single transaction, campaign scope, xmin compare-and-swap
      // and validation for every returned row. A conflict rolls back all pages.
      const records = updates.filter(row => row.table === table).map(row => ({
        id:row.id, campaign:row.campaign, version:row.version,
        portrait:row.next[0], gallery:row.next.slice(1), repair:row.fixLinks,
      }));
      for (const {text,count} of jsonBatches(records)) {
        const input = tx`jsonb_to_recordset(${text}::text::jsonb)
          as b(id uuid,campaign uuid,version text,portrait text,gallery jsonb,repair boolean)`;
        const saved = table === "world_articles"
          ? await tx`update public.world_articles a
              set cover_url=b.portrait, images=b.gallery,
                inline_links=case when b.repair then (a.inline_links #>> '{}')::jsonb else a.inline_links end
              from ${input}
              where a.id=b.id and a.campaign_id=b.campaign and a.xmin::text=b.version
              returning a.images=b.gallery as same_gallery,
                jsonb_typeof(a.images) as gallery_type, jsonb_typeof(a.inline_links) as links_type`
          : await tx`update public.${tx(table)} a set portrait_url=b.portrait
              from ${input}
              where a.id=b.id and a.campaign_id=b.campaign and a.xmin::text=b.version
              returning a.id`;
        if (saved.length !== count) {
          report.skipped++;
          throw new SafeError("Запись изменилась во время переноса. Транзакция отменена. Повторите проверку.");
        }
        if (table === "world_articles") requireValue(saved.every(row => row.same_gallery &&
          row.gallery_type === "array" && row.links_type === "object"),
          "Ошибка проверки галереи. Транзакция отменена.");
      }
    }
  });
  report.changed = updates.length;
}

async function main() {
  requireValue(args.length <= 1 && modes.includes(mode), "Использование: node scripts/migrate-media.mjs [" + modes.join(" | ") + "]");
  const usesStorage = ["--check-storage", "--apply", "--restore"].includes(mode);
  const config = usesStorage ? storageConfig() : null;
  if (usesStorage) {
    requireValue(config, "Проверьте SUPABASE_URL и SUPABASE_SECRET_KEY.");
    await assertPrivateBucket(config);
  }
  if (mode === "--check-storage") {
    console.log(JSON.stringify({mode,storage:"OK",bucket:"folio-media",private:true,
      keyType:config.key.startsWith("sb_secret_")?"secret":"legacy"},null,2));
    return;
  }
  const url = process.env.DIRECT_URL || process.env.DATABASE_URL;
  requireValue(url, "В .env требуется DIRECT_URL или DATABASE_URL.");
  const db = postgres(url, {prepare:false,max:1,connect_timeout:10});
  try {
    const updates = await planRows(db, config);
    if (report.failed) throw new SafeError("Обнаружены ошибки. Изменения в БД не применялись.");
    if (mode !== "--dry-run") await commitPlan(db, updates);
  } finally {
    await db.end({timeout:5});
  }
}

try {
  await main();
  if (mode !== "--check-storage") console.log(JSON.stringify(report, null, 2));
} catch (error) {
  const message = error?.message ?? "";
  const safe = error instanceof SafeError || /^(Private bucket unavailable \(\d{3}\)|Media bucket must be private|Media Storage is partially configured|Invalid SUPABASE_URL|Invalid SUPABASE_SECRET_KEY \(expected sb_secret_\.\.\.\)|A server secret key is required)$/.test(message);
  console.error(safe ? message : "Ошибка соединения, Storage или PostgreSQL. Проверьте конфигурацию и повторите dry-run.");
  if (mode !== "--check-storage") {
    if (!modes.includes(mode)) report.mode = "invalid";
    report.failed ||= 1;
    console.log(JSON.stringify(report, null, 2));
  }
  process.exitCode = 1;
}
