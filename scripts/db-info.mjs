import "dotenv/config";
import postgres from "postgres";

const sql = postgres(process.env.DATABASE_URL, { prepare: false, max: 1 });

try {
  const tables = await sql`
    select table_name
    from information_schema.tables
    where table_schema = 'public' and table_type = 'BASE TABLE'
    order by table_name
  `;

  if (tables.length === 0) {
    console.log("Таблиц нет.");
  }

  for (const { table_name } of tables) {
    const [{ n }] = await sql.unsafe(`select count(*)::int as n from "${table_name}"`);
    console.log(`${table_name}: ${n}`);
  }
} finally {
  await sql.end({ timeout: 2 });
}
