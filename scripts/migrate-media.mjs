/**
 * Safe, resumable transfer. By default only reports the number of pending images.
 * --apply: verifies both uploaded files before replacing the DB values.
 * --check-storage: checks the private bucket and key, without connecting to the DB.
 * --restore: recreates data URLs from storage before reverting application code.
 * Never deletes any objects, tables or records. Use a DB backup before apply.
 */
import "dotenv/config";
import postgres from "postgres";
import { assertPrivateBucket, decodeImage, digest, getStored, parseReference, storageConfig, storeImage } from "../src/lib/media-storage.mjs";
const args=process.argv.slice(2);
if(args.some(a=>!["--apply","--restore","--check-storage"].includes(a))||args.length>1){console.error("Использование: node scripts/migrate-media.mjs [--apply | --restore | --check-storage]");process.exit(1);}
const mode=args[0]??"--dry-run";
if (mode==="--check-storage") {
 try {
  const config=storageConfig();
  if(!config)throw new Error("Missing Storage configuration");
  await assertPrivateBucket(config);
  console.log(JSON.stringify({mode,storage:"OK",bucket:"folio-media",private:true,keyType:config.key.startsWith("sb_secret_")?"secret":"legacy"},null,2));
 } catch(error) {
  // Only print controlled error messages; never print request headers/API bodies.
  const allowed=/^(?:Private bucket unavailable \(\d{3}\)|Media bucket must be private|Missing Storage configuration|Media Storage is partially configured|Invalid SUPABASE_SECRET_KEY \(expected sb_secret_\.\.\.\)|A server secret key is required|Invalid SUPABASE_URL)$/;
  const detail=typeof error?.message==="string"&&allowed.test(error.message)?error.message:"Не удалось выполнить запрос к Storage";
  console.error("Storage check failed:",detail);
  process.exitCode=1;
 }
 process.exit(process.exitCode??0);
}
const url=process.env.DIRECT_URL||process.env.DATABASE_URL;
if(!url){console.error("В .env требуется DIRECT_URL или DATABASE_URL.");process.exit(1);}
const db=postgres(url,{prepare:false,max:1,connect_timeout:10});
let changed=0,skipped=0,failed=0,images=0,bytes=0;
const seen=new Map();
async function transfer(value,campaign,config){
 if(!value)return value;
 const ref=parseReference(value,campaign);
 if(mode==="--restore"){
   if(!ref)return value;
   const source=await getStored(config,ref.original);
   const original=Buffer.from(await source.arrayBuffer());
   if(digest(original)!==value.split(":")[2])throw new Error("Original verification failed");
   return "data:"+ref.mime+";base64,"+original.toString("base64");
 }
 if(ref)return value;
 // A duplicate cover/gallery image is uploaded/verified only once per campaign.
 const key=campaign+":"+digest(value);
 if(seen.has(key))return seen.get(key);
 const target=await storeImage(value,campaign,config);
 const paths=parseReference(target,campaign);
 if(!paths)throw new Error("Invalid Storage reference");
 const [full,thumb]=await Promise.all([getStored(config,paths.original),getStored(config,paths.thumb)]);
 if(digest(Buffer.from(await full.arrayBuffer()))!==digest(decodeImage(value)))throw new Error("Original verification failed");
 const preview=Buffer.from(await thumb.arrayBuffer());
 if(preview.length===0||preview.toString("ascii",8,12)!=="WEBP")throw new Error("Thumbnail verification failed");
 seen.set(key,target);
 return target;
}
async function scan(kind,config){
 let cursor="00000000-0000-0000-0000-000000000000";
 while(true){
  // Fetch one row at a time: never build a copy of the complete image catalogue.
  const rows=kind==="world_articles"
   ?await db`select id,campaign_id,cover_url,images from world_articles where id>${cursor} order by id limit 1`
   :await db`select id,campaign_id,portrait_url from ${db(kind)} where id>${cursor} order by id limit 1`;
  if(!rows.length)break;
  const row=rows[0];cursor=row.id;
  const arr=kind==="world_articles"?[row.cover_url,...row.images]:[row.portrait_url];
  const pending=arr.filter(v=>typeof v==="string"&&v&&(mode==="--restore"?parseReference(v,row.campaign_id):!parseReference(v,row.campaign_id)));
  images+=pending.length;bytes+=pending.reduce((n,x)=>n+Buffer.byteLength(x),0);
  if(!pending.length||mode==="--dry-run")continue;
  try{
   const next=[];
   for(const v of arr)next.push(await transfer(v,row.campaign_id,config));
   // Compare and swap: concurrent edits to images aren't overwritten.
   const result=kind==="world_articles"
    ?await db`update world_articles set cover_url=${next[0]},images=${db.json(next.slice(1))} where id=${row.id} and campaign_id=${row.campaign_id} and cover_url=${row.cover_url} and images=${db.json(row.images)} returning id`
    :await db`update ${db(kind)} set portrait_url=${next[0]} where id=${row.id} and campaign_id=${row.campaign_id} and portrait_url=${row.portrait_url} returning id`;
   if(result.length){changed++;console.log(kind,row.id,"OK");}else{skipped++;console.log(kind,row.id,"изменён одновременно: пропущен");}
  }catch{failed++;console.error(kind,row.id,"не удалось перенести; исходная запись сохранена");}
 }
}
try{
 const config=mode==="--dry-run"?null:storageConfig();
 if(mode!=="--dry-run"){if(!config)throw new Error("Missing Storage configuration");await assertPrivateBucket(config);}
 for(const kind of ["items","characters","world_articles"])await scan(kind,config);
 console.log(JSON.stringify({mode,images,bytes,changed,skipped,failed},null,2));
 if(failed||skipped)process.exitCode=1;
}catch(error){console.error("Миграция остановлена. Проверьте конфигурацию, закрытый bucket и доступ к БД.",error?.code??"");process.exitCode=1;}
finally{await db.end();}
