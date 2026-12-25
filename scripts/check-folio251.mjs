import "dotenv/config";
import postgres from "postgres";
import { readFile } from "node:fs/promises";

const meta = async file => JSON.parse(await readFile(new URL("../drizzle/meta/" + file + ".json", import.meta.url), "utf8"));
const tables = Object.values((await meta("0013_snapshot")).tables).map(table => table.name);
const { entries } = await meta("_journal");

async function inspect(url, runtime) {
  if (!url) throw Error();
  const sql = postgres(url, { prepare: false, max: 1, connect_timeout: 12 });
  try {
    const [journal] = runtime ? [{}] : await sql`select max(created_at)::text as stamp from drizzle.__drizzle_migrations`;
    const rows = await sql`
      select c.relname as name, c.relrowsecurity as rls,
        (r.rolsuper or r.rolbypassrls or (not c.relforcerowsecurity and pg_has_role(c.relowner,'USAGE'))) as allowed,
        exists(select 1 from pg_roles a where a.rolname in ('anon','authenticated')
          and (has_table_privilege(a.oid,c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
            or has_any_column_privilege(a.oid,c.oid,'SELECT,INSERT,UPDATE,REFERENCES'))) as exposed
      from pg_class c join pg_roles r on r.rolname=current_user
      where c.relnamespace='public'::regnamespace and c.relkind='r' and c.relname in ${sql(tables)}`;
    const [cols] = await sql`select count(*)::int as n from information_schema.columns
      where table_schema='public' and data_type='integer' and is_nullable='NO' and
        (table_name,column_name) in (('notes','revision'),('items','revision'),('auth_rate_limits','cleared_through'))`;
    if (rows.length !== tables.length || rows.some(t => !t.allowed)) throw Error();
    const version = runtime ? (cols.n === 3 ? 13 : 12) : entries.find(t => String(t.when) === journal.stamp)?.idx;
    const exposed = rows.filter(t => t.exposed).map(t => t.name);
    console.log("Таблиц", rows.length, "с RLS", rows.filter(t => t.rls).length, "с клиентскими правами", exposed);
    if (version === 12 && cols.n === 0) return 12;
    if (version === 13 && cols.n === 3 && !exposed.length && rows.every(t => t.rls)) return 13;
    throw Error();
  } finally { await sql.end(); }
}
try {
  const version = await inspect(process.env.DIRECT_URL ?? process.env.DATABASE_URL, false);
  if (process.env.DATABASE_URL && process.env.DIRECT_URL && process.env.DATABASE_URL !== process.env.DIRECT_URL &&
      await inspect(process.env.DATABASE_URL, true) !== version) throw Error();
  console.log(version === 12 ? "READY 0012 — сделайте резервную копию перед миграцией" : "OK 0013 — схема Folio 2.5.1 готова");
} catch {
  console.error("СТОП. Проверьте проект, журнал Drizzle, права серверной роли, RLS и клиентские права. Не запускайте db:push.");
  process.exitCode = 1;
}
