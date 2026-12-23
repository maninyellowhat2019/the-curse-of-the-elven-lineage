import { eq, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { characters, items, worldArticles, type Role } from "@/db/schema";
import { sessionSource } from "@/lib/auth";
import { portraitVisible } from "@/lib/card";
import { digest, getStored, inspectImage, parseReference, storageConfig, thumbnail } from "@/lib/media-storage.mjs";
import { THUMB_BATCH } from "@/lib/media-url";
import { timedRead } from "@/lib/performance";
import { isWorldId, worldVisibilityFilter } from "@/lib/world";

export const runtime = "nodejs";
const missing = () => new Response(null, {status:404,headers:{"Cache-Control":"private, no-store"}});

async function preview(value:string, campaignId:string) {
  const ref = parseReference(value, campaignId);
  if (!ref) return thumbnail((await inspectImage(value)).bytes);
  const config = storageConfig();
  if (!config) throw new Error("Storage unavailable");
  const file = await getStored(config, ref.thumb);
  return Buffer.from(await file.arrayBuffer());
}

export async function GET(request:Request) {
  const params = new URL(request.url).searchParams;
  const kind = params.get("kind");
  const files = [...new Set(params.getAll("file"))];
  if (!kind || !["characters","world","items"].includes(kind) || !files.length || files.length > THUMB_BATCH) return missing();
  const values = [];
  for (const file of files) {
    const [id,slot] = file.split(".");
    if (!isWorldId(id) || file !== id+"."+slot ||
        !(kind === "world" ? /^(cover|[0-5])$/.test(slot) : slot==="0")) return missing();
    values.push(sql`(${id}::uuid, ${slot}::text, ${file}::text)`);
  }
  const viewer = await sessionSource();
  if (!viewer) return missing();
  const input = sql`(values ${sql.join(values, sql`, `)}) as wanted(id,slot,file)`;
  const fields = {campaign:viewer.campaignId, file:sql<string>`wanted.file`};
  const userId = sql<string>`${viewer.userId}`;
  const db = getDb();
  // One statement per batch, even for multiple gallery slots. Never trust a
  // client-supplied campaign, storage path, or a previous authorization result.
  const query = kind === "characters"
    ? db.select({...fields,value:characters.portraitUrl}).from(viewer)
      .innerJoin(characters,eq(characters.campaignId,viewer.campaignId))
      .innerJoin(input,sql`wanted.id = ${characters.id}`).where(portraitVisible(userId))
    : kind === "items"
    ? db.select({...fields,value:items.portraitUrl}).from(viewer)
      .innerJoin(items,eq(items.campaignId,viewer.campaignId))
      .innerJoin(input,sql`wanted.id = ${items.id}`)
    : db.select({...fields,value:sql<string>`case when wanted.slot='cover' then
        coalesce(nullif(${worldArticles.coverUrl},''),${worldArticles.images}->>0)
        else ${worldArticles.images}->>(wanted.slot::int) end`}).from(viewer)
      .innerJoin(worldArticles,eq(worldArticles.campaignId,viewer.campaignId))
      .innerJoin(input,sql`wanted.id = ${worldArticles.id}`)
      .where(worldVisibilityFilter({userId,role:sql<Role>`${viewer.role}`}));
  const rows = (await timedRead("media.thumbs",query)).filter(row=>row.campaign && row.value);
  if (!rows.length) return missing();
  const etag = '"' + digest(JSON.stringify(rows.map(r=>[r.file,digest(r.value)]).sort())) + '"';
  const headers = {"Content-Type":"application/x-ndjson","Cache-Control":"private, no-cache, must-revalidate",
    "Vary":"Cookie","ETag":etag,"X-Content-Type-Options":"nosniff","Cross-Origin-Resource-Policy":"same-origin"};
  if (request.headers.get("if-none-match") === etag) return new Response(null,{status:304,headers});

  // Stream each small WebP as it becomes available. Do not send internal keys.
  const encoder = new TextEncoder();
  let stopped = false;
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let next = 0;
      async function worker() {
        while (!stopped && next < rows.length) {
          const row = rows[next++];
          if (!row.campaign) continue;
          let data = "";
          try {
            data = (await preview(row.value,row.campaign)).toString("base64");
          } catch { console.warn("[media] thumbnail unavailable"); }
          if (!stopped) controller.enqueue(encoder.encode(JSON.stringify([row.file,data])+"\n"));
        }
      }
      await Promise.all(Array.from({length:Math.min(rows.length,4)},worker));
      if (!stopped) controller.close();
    },
    cancel() { stopped = true; },
  });
  return new Response(stream,{headers});
}
