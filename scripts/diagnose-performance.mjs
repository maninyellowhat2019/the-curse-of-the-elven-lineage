import "dotenv/config";
import postgres from "postgres";
// Read-only diagnostics; prints no query text, content, identity or connection URL.
const url=process.env.DATABASE_URL||process.env.DIRECT_URL;
if(!url){console.error("Укажите DATABASE_URL в .env");process.exit(1);}
const db=postgres(url,{prepare:false,max:1,connect_timeout:10});
try{
 for(let i=0;i<5;i++){
  const start=performance.now();await db`select 1`;
  console.log("Database round-trip (ms)",Math.round(performance.now()-start));
 }
 await db.begin("read only",async tx=>{
  console.table(await tx`select relname as table, n_live_tup as estimated_rows, pg_total_relation_size(relid) as bytes
   from pg_stat_user_tables where schemaname='public' order by bytes desc`);
  console.table(await tx`select state,count(*)::int as connections from pg_stat_activity where datname=current_database() group by state`);
  console.table(await tx`select
   (select count(*) from items where portrait_url like 'data:image/%')::int as legacy_items,
   (select count(*) from characters where portrait_url like 'data:image/%')::int as legacy_characters,
   (select count(*) from world_articles where cover_url like 'data:image/%' or exists (select 1 from jsonb_array_elements_text(images) as x(image) where image like 'data:image/%'))::int as legacy_articles`);
 });
 try{
  console.table(await db`select queryid::text,calls,round(mean_exec_time::numeric,2)::text as avg_ms,round(max_exec_time::numeric,2)::text as max_ms,round(total_exec_time::numeric,2)::text as total_ms
   from pg_stat_statements order by total_exec_time desc limit 10`);
 }catch{console.log("pg_stat_statements недоступен. Проверьте Query Performance в Supabase.");}
}catch{console.error("Диагностика не выполнена: проверьте соединение и права.");process.exitCode=1;}
finally{await db.end();}
