import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

function createDb() {
  const url = process.env.DATABASE_URL;

  if (!url) {
    throw new Error(
      "DATABASE_URL не задан. Скопируйте .env.example в .env и укажите строку подключения к Postgres.",
    );
  }

  const sql = postgres(url, { prepare: false, max: 5 });

  return drizzle(sql, { schema });
}

type Db = ReturnType<typeof createDb>;

/**
 * Ленивое подключение к базе: модуль можно импортировать на этапе сборки,
 * когда переменные окружения ещё не нужны.
 */
const globalForDb = globalThis as unknown as { dndDb?: Db };

export function getDb(): Db {
  if (!globalForDb.dndDb) {
    globalForDb.dndDb = createDb();
  }

  return globalForDb.dndDb;
}
