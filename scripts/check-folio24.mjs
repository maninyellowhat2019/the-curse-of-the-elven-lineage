import "dotenv/config";
import postgres from "postgres";
import {readFile} from "node:fs/promises";
const env=process.env;
const url=env.DIRECT_URL||env.DATABASE_URL;
if(!url)throw new Error("Укажите DIRECT_URL или DATABASE_URL в .env");
const journal=JSON.parse(await readFile(new URL("../drizzle/meta/_journal.json",import.meta.url),"utf8"));
const sql=postgres(url,{prepare:false,max:1,connect_timeout:10});
try{
  const columns=await sql`select table_name,column_name from information_schema.columns
    where table_schema='public' and table_name in ('characters','requests')`;
  const cols=new Set(columns.map(r=>r.table_name+"."+r.column_name));
  const [reg]=await sql`select to_regclass('drizzle.__drizzle_migrations') is not null as journal`;
  const [latest]=reg.journal?await sql`select max(created_at)::text as stamp from drizzle.__drizzle_migrations`:[];
  const version=journal.entries.find(e=>String(e.when)===latest?.stamp)?.idx;
  const before=["characters.is_active","characters.revision","characters.spell_slots_used","requests.revision","requests.author_unread"];
  const added=["draft_step","open_fields","public_name","public_bio","uses_magic","mana_max","mana","counters"].map(k=>"characters."+k).concat("requests.reopened");
  if(!before.every(k=>cols.has(k)))throw Error();
  if(version===10&&added.every(k=>!cols.has(k))){
    console.log("READY 0010 — можно выполнить npm run db:migrate");
  }else if(version===11&&added.every(k=>cols.has(k))){
    const [row]=await sql`select count(*)::int as heroes,
       count(*) filter(where draft_step<>0)::int as drafts,
       count(*) filter(where uses_magic)::int as magic,
       count(*) filter(where mana<0 or mana>mana_max or draft_step not between 0 and 4 or
         (draft_step>0 and (not is_hidden or is_active)) or jsonb_typeof(counters)<>'array')::int as invalid
       from public.characters`;
    if(row.invalid)throw Error();
    console.log("OK 0011 — структура Folio 2.4 готова",row);
  }else throw Error();
}catch{
  console.error("Не удалось подтвердить версию или целостность схемы. Сверьте подключение, журнал Drizzle и столбцы. Не запускайте db:push.");
  process.exitCode=1;
}finally{await sql.end()}
