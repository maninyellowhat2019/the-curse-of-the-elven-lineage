import "dotenv/config";
import postgres from "postgres";

const url = process.argv[2] ?? process.env.DATABASE_URL;

if (!url) {
  console.error("DATABASE_URL не задан.");
  process.exit(1);
}

const sql = postgres(url, { prepare: false, max: 1, connect_timeout: 15 });

try {
  const [row] = await sql`select current_database() as db, current_user as usr, version() as ver`;
  console.log("OK");
  console.log("  database:", row.db);
  console.log("  user:    ", row.usr);
  console.log("  version: ", row.ver.split(",")[0]);
} catch (error) {
  console.error("FAIL:", error.message);
  process.exitCode = 1;
} finally {
  await sql.end({ timeout: 2 });
}
