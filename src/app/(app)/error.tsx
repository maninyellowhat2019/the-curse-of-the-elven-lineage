"use client";

export default function AppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const looksLikeDb =
    error.message.includes("DATABASE_URL") ||
    error.message.toLowerCase().includes("connect") ||
    error.message.toLowerCase().includes("econnrefused");

  return (
    <div className="mx-auto max-w-md rounded-2xl border border-line bg-panel p-6">
      <h1 className="text-lg font-semibold">Что-то сломалось</h1>
      <p className="mt-2 text-sm text-zinc-400">
        {looksLikeDb
          ? "Нет подключения к базе данных. Проверьте DATABASE_URL в .env и выполните миграции: npm run db:migrate."
          : "Попробуйте повторить действие. Если не помогает — посмотрите логи сервера."}
      </p>
      <button
        type="button"
        onClick={reset}
        className="mt-4 rounded-xl border border-line bg-panel-2 px-4 py-2 text-sm transition hover:border-accent/40"
      >
        Повторить
      </button>
    </div>
  );
}
