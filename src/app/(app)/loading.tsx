import { LoaderCircle } from "lucide-react";

export default function Loading() {
  return (
    <section role="status" aria-live="polite" className="folio-frame space-y-3 rounded-xl border border-line bg-panel p-5 sm:p-6"><span className="folio-progress" aria-hidden="true"/>
      <div className="flex items-center gap-3">
        <LoaderCircle aria-hidden="true" className="size-6 shrink-0 text-accent motion-safe:animate-spin" />
        <h1 className="font-serif text-2xl font-semibold text-ink">Открываем страницу…</h1>
      </div>
      <p className="text-sm text-muted">Получаем данные кампании.</p>
      <div aria-hidden="true" className="space-y-2 py-2 motion-safe:animate-pulse">
        <div className="h-4 w-3/4 rounded bg-panel-2" />
        <div className="h-4 w-11/12 rounded bg-panel-2" />
        <div className="h-4 w-1/2 rounded bg-panel-2" />
      </div>
    </section>
  );
}
