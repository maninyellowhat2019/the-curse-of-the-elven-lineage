import "dotenv/config";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import postgres from "postgres";

/**
 * Дамп данных кампании в JSON.
 *
 * Схема не выгружается: она восстанавливается из миграций в `drizzle/`.
 * Здесь только строки таблиц — чтобы вернуть кампанию, если что-то пойдёт не так.
 *
 * Использование:
 *   npm run db:backup
 *   node scripts/backup.mjs "<строка подключения>"
 *
 * В файле есть `password_hash` и портреты персонажей — публиковать его нельзя.
 */

const url = process.argv[2] ?? process.env.DIRECT_URL ?? process.env.DATABASE_URL;

if (!url) {
  console.error("Не задан DIRECT_URL или DATABASE_URL.");
  process.exit(1);
}

const sql = postgres(url, { prepare: false, max: 1, connect_timeout: 20 });

try {
  const tables = await sql`
    select table_name
    from information_schema.tables
    where table_schema = 'public' and table_type = 'BASE TABLE'
    order by table_name
  `;

  const stamp = new Date().toISOString().slice(0, 19).replace("T", "_").replace(/:/g, "-");
  const dir = process.env.BACKUP_DIR ?? "backups";
  await mkdir(dir, { recursive: true });

  const file = path.join(dir, `dnd-${stamp}.json`);
  const dump = { createdAt: new Date().toISOString(), tables: {} };
  let totalRows = 0;

  // Один снапшот: при повторяющемся чтении все таблицы видят одно состояние базы,
  // иначе запись во время выгрузки может дать несогласованные данные.
  await sql.begin("isolation level repeatable read", async (tx) => {
    // One protocol batch. Keep native column decoders and the original dump format.
    const results = tables.length ? await tx.batch(tables.map(({table_name}) =>
      tx`select * from public.${tx(table_name)}`)) : [];
    for (const [index, { table_name }] of tables.entries()) {
      const rows = results[index];
      dump.tables[table_name] = rows;
      totalRows += rows.length;
      console.log(`${table_name}: ${rows.length}`);
    }
  });

  await writeFile(file, JSON.stringify(dump), "utf8");

  console.log(`\nOK: ${file}`);
  console.log(`  таблиц: ${tables.length}, строк: ${totalRows}`);
  console.log("  в дампе есть password_hash и портреты — не публикуйте файл.");
} catch (error) {
  console.error("FAIL:", error.message);
  process.exitCode = 1;
} finally {
  await sql.end({ timeout: 2 });
}
