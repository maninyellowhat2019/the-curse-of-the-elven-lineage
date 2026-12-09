import { ChapterLabel } from "@/components/folio";
import type { Metadata } from "next";
import Link from "next/link";
import { requireSession } from "@/lib/auth";
import {
  loadWorldArticleOptions,
  isWorldArticleType,
  worldParentTypes,
  WORLD_RACE_FIELD_TYPES,
  loadWorldCharacterOptions,
  loadWorldItemOptions,
  loadWorldRaceOptions,
  loadWorldTagOptions,
} from "@/lib/world";
import { emptyWorldArticleInput } from "@/lib/world-input";
import { WorldArticleForm } from "@/components/world/world-article-form";

export const metadata: Metadata = { title: "Новая статья мира" };

export default async function NewWorldArticlePage({ searchParams }: { searchParams: Promise<{ type?: string; parent?: string }> }) {
  const session = await requireSession();

  if (!session.campaign) {
    return <p className="text-sm text-zinc-400">Кампания не найдена.</p>;
  }

  const viewer = { userId: session.user.id, role: session.role };
  const [articles, races, tags, characters, items] = await Promise.all([
    loadWorldArticleOptions(session.campaign.id, viewer),
    loadWorldRaceOptions(session.campaign.id, viewer),
    loadWorldTagOptions(session.campaign.id),
    loadWorldCharacterOptions(session.campaign.id, viewer),
    loadWorldItemOptions(session.campaign.id),
  ]);

  const params = await searchParams;
  const initial = emptyWorldArticleInput(isWorldArticleType(params.type) ? params.type : "RACE");
  const parent = articles.find((row) => row.id === params.parent && worldParentTypes(initial.type).includes(row.type));
  if (parent) {
    initial.parentId = parent.id;
    if (WORLD_RACE_FIELD_TYPES.has(initial.type)) initial.raceId = parent.type === "RACE" ? parent.id : parent.raceId;
  }
  return (
    <div className="space-y-5">
      <div>
        <Link href="/world" className="text-sm text-zinc-400 transition hover:text-zinc-200">
          ← Мир
        </Link>
        <div className="mt-3"><ChapterLabel href="/world" /></div>
        <h1 className="mt-2 break-words font-serif text-3xl font-semibold leading-tight sm:text-4xl">Новая статья мира</h1>
        <p className="mt-1 text-sm text-zinc-400">
          По умолчанию статья сохраняется как черновик: её видите вы и мастер. Опубликовать
          можно в любой момент, изменив видимость.
        </p>
      </div>

      <WorldArticleForm
        initial={initial}
        mode="create"
        options={{ articles, races, tags, characters, items }}
        canCreateSecret={session.role === "DM"}
      />
    </div>
  );
}
