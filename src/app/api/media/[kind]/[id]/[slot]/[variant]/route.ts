import {portraitVisible} from "@/lib/card";
import { and, eq, or, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { characters, items, worldArticles } from "@/db/schema";
import { getSession } from "@/lib/auth";
import { isWorldId, worldVisibilityFilter } from "@/lib/world";
import { digest, getStored, inspectImage, parseReference, storageConfig, thumbnail } from "@/lib/media-storage.mjs";

export const runtime = "nodejs";
const missing = () => new Response(null,{status:404,headers:{"Cache-Control":"private, no-store"}});
export async function GET(request:Request,{params}:{params:Promise<{kind:string;id:string;slot:string;variant:string}>}) {
  const {kind,id,slot,variant}=await params;
  if (!isWorldId(id) || !["items","characters","world"].includes(kind) || !["thumb","full"].includes(variant)) return missing();
  if (kind==="world" ? !/^(?:cover|[0-5])$/.test(slot) : slot!=="0") return missing();
  const session=await getSession();
  if (!session?.campaign) return missing();
  const campaignId=session.campaign.id, db=getDb();
  const viewer={userId:session.user.id,role:session.role};
  let value:string|undefined|null;
  try {
    if (kind==="items") {
      const [row]=await db.select({value:items.portraitUrl}).from(items).where(and(eq(items.id,id),eq(items.campaignId,campaignId))).limit(1);
      value=row?.value;
    } else if (kind==="characters") {
      const [row]=await db.select({value:characters.portraitUrl}).from(characters).where(and(eq(characters.id,id),eq(characters.campaignId,campaignId),portraitVisible(viewer.userId))).limit(1);
      value=row?.value;
    } else {
      const image=slot==="cover" ? sql<string>`coalesce(nullif(${worldArticles.coverUrl},''),${worldArticles.images}->>0)` : sql<string>`${worldArticles.images}->>${Number(slot)}::int`;
      const [row]=await db.select({value:image}).from(worldArticles).where(and(eq(worldArticles.id,id),eq(worldArticles.campaignId,campaignId),worldVisibilityFilter(viewer))).limit(1);
      value=row?.value;
    }
    if (!value) return missing();
    const ref=parseReference(value,campaignId);
    // Browser can reuse bytes after server re-checks permissions; never shared/CDN cache.
    const etag='"'+digest(value+":"+variant+":v1")+'"';
    const headers=new Headers({"Cache-Control":"private, no-cache, max-age=0, must-revalidate","Vary":"Cookie","ETag":etag,"X-Content-Type-Options":"nosniff","Cross-Origin-Resource-Policy":"same-origin"});
    if (request.headers.get("if-none-match")===etag) return new Response(null,{status:304,headers});
    if (ref) {
      const config=storageConfig();
      if (!config) throw new Error("Storage configuration missing");
      const source=await getStored(config,variant==="thumb"?ref.thumb:ref.original);
      headers.set("Content-Type",variant==="thumb"?"image/webp":ref.mime);
      return new Response(source.body,{headers});
    }
    const image=await inspectImage(value);
    const bytes=variant==="thumb"?await thumbnail(image.bytes):image.bytes;
    headers.set("Content-Type",variant==="thumb"?"image/webp":image.mime);
    return new Response(new Uint8Array(bytes),{headers});
  } catch {
    // No DB parameters, media contents or credentials in logs.
    console.warn("[media] read failed",{kind,variant});
    return new Response(null,{status:503,headers:{"Cache-Control":"private, no-store"}});
  }
}
