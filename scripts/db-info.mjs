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

  if (tables.length) {
    // All names are SQL identifiers supplied by the catalog and quoted by the driver.
    const counts = tables.map(({table_name},i) =>
      sql`select ${i}::int as position, count(*)::text as n from public.${sql(table_name)}`);
    const union = counts.reduce((left,right) => sql`${left} union all ${right}`);
    const result = await sql`${union} order by position`;
    for (const {position,n} of result) console.log(`${tables[position].table_name}: ${n}`);
  }
} finally {
  await sql.end({ timeout: 2 });
}
