// Server-only module shared by Next route handlers and the offline migration.
import { createHash } from "node:crypto";
import sharp from "sharp";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const FORMATS = { jpeg: "image/jpeg", png: "image/png", webp: "image/webp" };
const BUCKET = "folio-media";
export const digest = (bytes) => createHash("sha256").update(bytes).digest("hex");
export function storageConfig(env = process.env) {
  const url = env.SUPABASE_URL?.trim();
  const secret = env.SUPABASE_SECRET_KEY?.trim();
  const legacy = env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  // Prefer the current opaque secret key. Keep the legacy key as a temporary
  // fallback so an existing deployment keeps working while its variables change.
  const key = secret || legacy;
  if (!url && !key) return null;
  if (!url || !key) throw new Error("Media Storage is partially configured");
  if (secret && (!secret.startsWith("sb_secret_") || secret.length <= "sb_secret_".length)) throw new Error("Invalid SUPABASE_SECRET_KEY (expected sb_secret_...)");
  if (key.startsWith("sb_publishable_")) throw new Error("A server secret key is required");
  const parsed = new URL(url);
  if (parsed.protocol !== "https:" || parsed.username || parsed.password || parsed.search || parsed.hash || parsed.pathname !== "/") throw new Error("Invalid SUPABASE_URL");
  return { url: parsed.origin, key };
}
export function parseReference(value, campaignId) {
  const m = /^storage:v1:([a-f0-9]{64}):(jpeg|png|webp)$/.exec(value);
  if (!m || !UUID.test(campaignId)) return null;
  const prefix = campaignId + "/" + m[1];
  return { original: prefix + "." + m[2], thumb: prefix + ".thumb-v1.webp", mime: FORMATS[m[2]] };
}
export function decodeImage(value) {
  const m = /^data:image\/(jpe?g|png|webp);base64,([A-Za-z0-9+/]+={0,2})$/i.exec(value);
  if (!m || value.length > 8_000_000) throw new Error("Invalid image");
  return Buffer.from(m[2], "base64");
}
export async function inspectImage(value) {
  const bytes = decodeImage(value);
  const {format} = await sharp(bytes, {limitInputPixels: 25_000_000}).metadata();
  if (!FORMATS[format]) throw new Error("Unsupported image");
  return {bytes, format, mime: FORMATS[format]};
}
export async function thumbnail(bytes) {
  return sharp(bytes, {limitInputPixels: 25_000_000}).rotate().resize(320,320,{fit:"inside",withoutEnlargement:true}).webp({quality:78}).toBuffer();
}
function storageHeaders(config) {
  // New API keys are opaque, not JWTs. The Supabase gateway resolves them
  // to the service_role internally from apikey; do NOT treat them as Bearer JWTs.
  if (config.key.startsWith("sb_secret_")) return {apikey: config.key};
  // Legacy JWTs remain supported during the rollout only.
  return {apikey: config.key, Authorization: "Bearer " + config.key};
}
export async function assertPrivateBucket(config) {
  const response=await fetch(config.url+"/storage/v1/bucket/"+BUCKET,{headers:storageHeaders(config),cache:"no-store",redirect:"error",signal:AbortSignal.timeout(10_000)});
  if(!response.ok) throw new Error("Private bucket unavailable ("+response.status+")");
  const bucket=await response.json();
  if(bucket.public!==false) throw new Error("Media bucket must be private");
}
async function upload(config, path, body, mime) {
  const response = await fetch(config.url + "/storage/v1/object/" + BUCKET + "/" + path, {
    method:"POST", headers:{...storageHeaders(config), "Content-Type":mime,"x-upsert":"true","Cache-Control":"3600"},
    body, cache:"no-store", redirect:"error", signal:AbortSignal.timeout(20_000),
  });
  if (!response.ok) throw new Error("Storage upload failed (" + response.status + ")");
}
export async function getStored(config, path) {
  const response = await fetch(config.url + "/storage/v1/object/authenticated/" + BUCKET + "/" + path, {
    headers:storageHeaders(config), cache:"no-store", redirect:"error", signal:AbortSignal.timeout(15_000),
  });
  if (!response.ok) throw new Error("Storage read failed (" + response.status + ")");
  return response;
}
export async function storeImage(value, campaignId, config = storageConfig()) {
  if (!value) return "";
  if (parseReference(value,campaignId)) return value; // only pass references already trusted by the server
  if (!UUID.test(campaignId)) throw new Error("Invalid campaign");
  const {bytes,format,mime} = await inspectImage(value);
  if (!config) return value; // gradual deployment; do not break existing uploads
  await assertPrivateBucket(config);
  const hash = digest(bytes);
  const ref = "storage:v1:" + hash + ":" + format;
  const path = parseReference(ref,campaignId);
  const preview = await thumbnail(bytes);
  // Only return a DB reference once both objects have been uploaded.
  await Promise.all([upload(config,path.original,bytes,mime),upload(config,path.thumb,preview,"image/webp")]);
  return ref;
}
