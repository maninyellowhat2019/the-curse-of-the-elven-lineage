import {portraitVisible} from "@/lib/card";
import { and, eq, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { characters, items, worldArticles, type Role } from "@/db/schema";
import { sessionSource } from "@/lib/auth";
import { timedRead } from "@/lib/performance";
import { isWorldId, worldVisibilityFilter } from "@/lib/world";
import { digest, getStored, inspectImage, parseReference, storageConfig, thumbnail } from "@/lib/media-storage.mjs";

export const runtime = "nodejs";
const missing = () => new Response(null,{status:404,headers:{"Cache-Control":"private, no-store"}});
export async function GET(request:Request,{params}:{params:Promise<{kind:string;id:string;slot:string;variant:string}>}) {
  const {kind,id,slot,variant}=await params;
  if (!isWorldId(id) || !["items","characters","world"].includes(kind) || !["thumb","full"].includes(variant)) return missing();
  if (kind==="world" ? !/^(?:cover|[0-5])$/.test(slot) : slot!=="0") return missing();
  const viewer=await sessionSource();
  if (!viewer) return missing();
  const db=getDb();
  const {campaignId: campaign}=viewer;
  const userId=sql<string>`${viewer.userId}`;
  try {
    // One authorization check per request, including conditional requests.
    // The session, campaign and visibility checks all run before ETag/Storage.
    const worldImage=slot==="cover" ? sql<string>`coalesce(nullif(${worldArticles.coverUrl},''),${worldArticles.images}->>0)`
      : sql<string>`${worldArticles.images}->>${Number(slot)}::int`;
    const query=kind==="characters" ?
      db.select({campaignId:campaign,value:characters.portraitUrl}).from(viewer)
        .innerJoin(characters,eq(characters.campaignId,campaign))
        .where(and(eq(characters.id,id),portraitVisible(userId))).limit(1)
      : kind==="items" ?
      db.select({campaignId:campaign,value:items.portraitUrl}).from(viewer)
        .innerJoin(items,eq(items.campaignId,campaign)).where(eq(items.id,id)).limit(1)
      : db.select({campaignId:campaign,value:worldImage}).from(viewer)
        .innerJoin(worldArticles,eq(worldArticles.campaignId,campaign))
        .where(and(eq(worldArticles.id,id),worldVisibilityFilter({userId,role:sql<Role>`${viewer.role}`}))).limit(1);
    const [row]=await timedRead("media.access",query);
    if (!row?.value || !row.campaignId) return missing();
    const {value,campaignId}=row;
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
