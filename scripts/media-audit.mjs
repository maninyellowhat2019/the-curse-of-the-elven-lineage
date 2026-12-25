import "dotenv/config";
import postgres from "postgres";
import { parseReference } from "../src/lib/media-storage.mjs";

// A single read-only snapshot, including private articles. This script never
// deletes files. Updates currently in progress can still create false positives.
const url = process.env.DIRECT_URL ?? process.env.DATABASE_URL;
if (!url) throw new Error("Укажите строку подключения в .env");
const sql = postgres(url, { prepare: false, max: 1, connect_timeout: 12 });
try {
  const report = await sql.begin("isolation level repeatable read read only", async tx => {
    const [access] = await tx`
      select not b.public and not row_security_active('storage.objects'::regclass)
        and not row_security_active('public.characters'::regclass)
        and not row_security_active('public.items'::regclass)
        and not row_security_active('public.world_articles'::regclass) as complete
      from storage.buckets b where id='folio-media'`;
    if (!access?.complete) throw Error();
    const refs = await tx`
      select campaign_id, portrait_url as ref from characters where portrait_url like 'storage:%'
      union all select campaign_id,portrait_url from items where portrait_url like 'storage:%'
      union all select campaign_id,cover_url from world_articles where cover_url like 'storage:%'
      union all select campaign_id,image from world_articles cross join lateral
        jsonb_array_elements_text(images) as g(image) where image like 'storage:%'`;
    const expected = new Set();
    for (const {campaign_id,ref} of refs) {
      const pair = parseReference(ref,campaign_id);
      if (!pair) throw Error();
      expected.add(pair.original);
      expected.add(pair.thumb);
    }
    const files = await tx`
      select name, greatest(created_at,updated_at) < now() - interval '7 days' as old
      from storage.objects where bucket_id='folio-media'
        and name ~ '^[0-9a-f-]{36}/[0-9a-f]{64}[.](png|jpeg|webp|thumb-v1[.]webp)$'`;
    const missing = new Set(expected);
    const candidates = [];
    let recent = 0;
    for (const file of files) {
      if (missing.delete(file.name)) continue;
      if (file.old) candidates.push(file.name);
      else recent++;
    }
    return { mode:"read-only", references:refs.length, uniqueFiles:expected.size, objects:files.length,
      recentlyUnlinked:recent, candidates:candidates.length, missing:missing.size,
      ...(process.argv.includes("--details") ? {unlinkedPaths:candidates,missingPaths:[...missing]} : {}) };
  });
  console.log(JSON.stringify(report,null,2));
  if (report.missing) process.exitCode = 2;
} catch {
  console.error("Не удалось проверить все ссылки и приватный бакет folio-media. Проверьте проект, права и формат галерей. Изменений нет.");
  process.exitCode = 1;
} finally {
  await sql.end();
}
