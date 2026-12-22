"use client";

import Link from "@/components/navigation-progress";

export default function WorldError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <section role="alert" className="folio-frame space-y-3 rounded-xl border border-line bg-panel p-5 sm:p-6">
      <h1 className="font-serif text-2xl font-semibold text-ink">Не удалось загрузить страницу мира</h1>
      <p className="text-sm text-muted">Попробуйте повторить загрузку. Если ошибка повторится, сообщите мастеру время ошибки и код ниже.</p>
      {error.digest && <p className="break-all text-xs text-muted">Код ошибки: {error.digest}</p>}
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={reset} className="rounded border border-accent bg-accent px-3 py-2 text-sm font-semibold text-action-ink">Повторить</button>
        <button type="button" onClick={() => window.location.reload()} className="rounded border border-line bg-panel-2 px-3 py-2 text-sm text-ink">Перезагрузить страницу</button>
        <Link href="/world" prefetch={false} className="rounded border border-line bg-panel-2 px-3 py-2 text-sm text-ink">К списку статей</Link>
      </div>
    </section>
  );
}
