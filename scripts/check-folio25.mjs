// Read-only preflight / postflight. Use the same URL precedence as Drizzle.
import "dotenv/config";
import postgres from "postgres";
import { readFile } from "node:fs/promises";
const url=process.env.DIRECT_URL??process.env.DATABASE_URL;
if(!url)throw new Error("Укажите DIRECT_URL или DATABASE_URL в .env");
const journal=JSON.parse(await readFile(new URL("../drizzle/meta/_journal.json",import.meta.url),"utf8"));
const sql=postgres(url,{prepare:false,max:1,connect_timeout:12});
try{
  const [last]=await sql`select max(created_at)::text as stamp from drizzle.__drizzle_migrations`;
  const version=journal.entries.find(r=>String(r.when)===last.stamp)?.idx;
  const rows=await sql`select column_name as name,data_type as type,is_nullable as nullable,column_default as def
    from information_schema.columns where table_schema='public' and table_name='characters'`;
  const cols=new Map(rows.map(v=>[v.name,v]));
  const keys=["share_sheet","spell_dc_override","spell_attack_override"];
  if(!["id","draft_step","uses_magic","mana","counters","public_bio","revision","spells"].every(k=>cols.has(k)))throw Error();
  if(version===11&&keys.every(k=>!cols.has(k)))console.log("READY 0011 — можно выполнить npm run db:migrate");
  else if(version===12&&cols.get(keys[0])?.type==="boolean"&&cols.get(keys[0]).nullable==="NO"&&
    cols.get(keys[0]).def==="false"&&keys.slice(1).every(k=>cols.get(k)?.type==="integer"&&cols.get(k).nullable==="YES")){
    const [counts]=await sql`select count(*)::int as heroes, count(*) filter(where share_sheet)::int as shared,
      count(*) filter(where share_sheet and (is_hidden or draft_step<>0))::int as invalid from public.characters`;
    if(counts.invalid)throw Error();
    console.log("OK 0012 — структура Folio 2.5 готова",counts);
  }else throw Error();
}catch{
  console.error("Не удалось подтвердить схему 2.4 или 2.5. Проверьте проект, подключение и журнал Drizzle. Не запускайте db:push.");
  process.exitCode=1;
}finally{await sql.end()}
