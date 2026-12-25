import { DrizzleQueryError } from "drizzle-orm/errors";
import postgres from "postgres";

// Only database errors are handled here. Next.js redirects and validation
// signals must reach their normal handlers. Never propagate the ORM cause.
export function databaseFailure(operation: string, error: unknown) {
  const orm = error instanceof DrizzleQueryError;
  if (!orm && !(error instanceof postgres.PostgresError)) throw error;
  const cause = orm ? error.cause : error;
  const code = cause instanceof postgres.PostgresError && /^[A-Z0-9]{5}$/.test(cause.code) ? cause.code : "DB";
  const event = crypto.randomUUID();
  console.error("[database]", {
    operation,
    code,
    event
  });
  return {
    error: "Не удалось выполнить операцию. Обновите данные перед повтором. Код " + event.slice(0, 8)
  };
}
