import type { Metadata } from "next";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { requireSession } from "@/lib/auth";
import { SECTIONS } from "@/lib/sections";

export const metadata: Metadata = { title: "Главная" };

export default async function DashboardPage() {
  const { user, campaign, role } = await requireSession();
  const sections = SECTIONS.filter((section) => !section.dmOnly || role === "DM");
  const firstName = user.displayName.split(" ")[0];

  return (
    <div className="space-y-8">
      <section className="folio-frame rounded-2xl border border-line bg-panel px-5 py-7 sm:px-8 sm:py-10">
        <p className="text-xs font-medium uppercase tracking-[0.2em] text-accent">Кампания</p>
        <h1 className="mt-3 break-words font-serif text-4xl font-semibold tracking-normal sm:text-5xl">
          Привет, {firstName}
        </h1>
        <p className="mt-2 text-sm text-muted">
          {campaign ? campaign.name : "Кампания ещё не создана"}
          <span className="mx-1.5 text-muted">·</span>
          {role === "DM" ? "Мастер игры" : "Игрок"}
        </p>
      </section>

      <section>
        <h2 className="folio-section-title mb-4 font-serif text-2xl font-semibold uppercase tracking-wider text-ink">Разделы</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          {sections.map((section) => (
            <Link
              key={section.href}
              href={section.href}
              className="folio-frame group flex items-start gap-4 rounded-2xl border border-line bg-panel p-4 transition hover:border-accent/60 hover:bg-panel-2 sm:p-5"
            >
              <span className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-accent/30 bg-accent-soft text-accent">
                <section.icon className="size-5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center gap-2">
                  <span className="font-serif text-xl font-semibold leading-tight tracking-wide">{section.label}</span>
                  {section.status === "soon" ? (
                    <span className="rounded-sm border border-line px-2 py-0.5 text-[10px] uppercase tracking-wide text-muted">
                      Скоро
                    </span>
                  ) : null}
                </span>
                <span className="mt-1 block text-sm text-muted">{section.description}</span>
              </span>
              <ChevronRight className="mt-1 size-4 shrink-0 text-muted transition group-hover:text-accent" />
            </Link>
          ))}
        </div>
      </section>

      <section className="folio-frame rounded-2xl border border-line bg-panel p-4 text-sm text-muted">
        Этап 1 готов: раздел «Персонажи» — листы PC и NPC с автоматическим расчётом характеристик. Остальные разделы — следующими шагами.
      </section>
    </div>
  );
}
