import { ChapterLabel } from "@/components/folio";
import type { Metadata } from "next";
import Link from "@/components/navigation-progress";
import { notFound } from "next/navigation";
import { requireSession } from "@/lib/auth";
import { loadWorldTagsWithCounts } from "@/lib/world";
import { TagManager } from "@/components/world/tag-manager";

export const metadata: Metadata = { title: "Теги мира" };

export default async function WorldTagsPage() {
  const session = await requireSession();

  if (!session.campaign || session.role !== "DM") {
    notFound();
  }

  const tags = await loadWorldTagsWithCounts(session.campaign.id);

  return (
    <div className="space-y-5">
      <div>
        <Link prefetch={false} href="/world" className="text-sm text-zinc-400 transition hover:text-zinc-200">
          ← Мир
        </Link>
        <div className="mt-3"><ChapterLabel href="/world" /></div>
        <h1 className="mt-2 break-words font-serif text-3xl font-semibold leading-tight sm:text-4xl">Теги мира</h1>
        <p className="mt-1 text-sm text-zinc-400">
          Справочник тегов ведёт мастер. Игроки выбирают теги в форме статьи, а удаление тега
          убирает его из всех статей.
        </p>
      </div>

      <TagManager tags={tags} />
    </div>
  );
}
