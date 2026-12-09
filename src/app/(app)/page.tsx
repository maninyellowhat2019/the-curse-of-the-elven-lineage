import type { Metadata } from "next";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { requireSession } from "@/lib/auth";
import { APP_NAME, SECTIONS } from "@/lib/sections";
import { CampaignEmblem, FolioMark } from "@/components/folio";

export const metadata: Metadata = { title: { absolute: APP_NAME } };

export default async function DashboardPage() {
  const { user, role } = await requireSession();
  const sections = SECTIONS.filter((section) => !section.dmOnly || role === "DM");
  const firstName = user.displayName.split(" ")[0];

  return (
    <div className="space-y-8">
      <section className="folio-frame folio-paper-shadow rounded-2xl border border-line bg-panel px-5 py-8 text-center sm:px-8 sm:py-12">
        <CampaignEmblem className="mx-auto size-28 text-accent sm:size-32" />
        <h1 className="mx-auto mt-3 max-w-3xl break-words font-serif text-4xl font-semibold leading-[1.05] text-ink sm:text-6xl">
          {APP_NAME}
        </h1>
        <div aria-hidden="true" className="mx-auto my-5 flex max-w-64 items-center justify-center gap-3 text-accent">
          <span className="h-px flex-1 bg-line" />
          <FolioMark kind="star" className="size-6" />
          <span className="h-px flex-1 bg-line" />
        </div>
        <p className="text-sm text-muted">
          Привет, {firstName}<span className="mx-2">·</span>{role === "DM" ? "Мастер игры" : "Игрок"}
        </p>
      </section>

      <section>
        <h2 className="folio-section-title mb-4 font-serif text-2xl font-semibold uppercase tracking-wider text-ink">Оглавление</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          {sections.map((section) => (
            <Link
              key={section.href}
              href={section.href}
              className="folio-frame folio-paper-shadow group flex items-start gap-4 rounded-2xl border border-line bg-panel p-4 transition hover:border-accent/60 hover:bg-panel-2 sm:p-5"
            >
              <span className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-accent/30 bg-accent-soft text-accent">
                <FolioMark kind={section.ornament} className="size-7" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="mb-1 block text-[10px] font-semibold uppercase tracking-[0.18em] text-accent">Глава {section.chapter}</span>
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
    </div>
  );
}
