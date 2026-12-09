import { ChapterLabel } from "@/components/folio";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { and, eq, or } from "drizzle-orm";
import { getDb } from "@/db";
import {
  characters,
  worldArticleTags,
  worldArticles,
  worldCharacterLinks,
  worldItemLinks,
  worldRelations,
} from "@/db/schema";
import { requireSession } from "@/lib/auth";
import {
  canEditWorldArticle,
  canDeleteWorldArticle,
  countWorldChildren,
  canChangeWorldVisibility,
  isWorldId,
  loadWorldArticleOptions,
  loadWorldCharacterOptions,
  loadWorldItemOptions,
  loadWorldRaceOptions,
  loadWorldTagOptions,
  worldVisibilityFilter,
} from "@/lib/world";
import { worldArticleToInput } from "@/lib/world-input";
import { deleteWorldArticleAction } from "@/lib/actions/world";
import { ConfirmDeleteButton } from "@/components/confirm-delete-button";
import { WorldArticleForm } from "@/components/world/world-article-form";

export const metadata: Metadata = { title: "Редактирование статьи мира" };

export default async function EditWorldArticlePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await requireSession();

  if (!session.campaign) {
    notFound();
  }

  const { id } = await params;
  if (!isWorldId(id)) notFound();
  const viewer = { userId: session.user.id, role: session.role };

  const [article] = await getDb()
    .select()
    .from(worldArticles)
    .where(
      and(
        eq(worldArticles.id, id),
        eq(worldArticles.campaignId, session.campaign.id),
        worldVisibilityFilter(viewer),
      ),
    )
    .limit(1);

  if (!article || !canEditWorldArticle(viewer, article)) {
    notFound();
  }

  const [relationRows, tagRows, characterRows, itemRows, articles, races, tags, characterOptions, itemOptions] =
    await Promise.all([
      getDb()
        .select({ kind: worldRelations.kind, targetId: worldRelations.targetId })
        .from(worldRelations)
        .innerJoin(worldArticles, eq(worldArticles.id, worldRelations.targetId))
        .where(
          and(
            eq(worldRelations.sourceId, id),
            eq(worldArticles.campaignId, session.campaign.id),
            worldVisibilityFilter(viewer),
          ),
        ),
      getDb()
        .select({ tagId: worldArticleTags.tagId })
        .from(worldArticleTags)
        .where(eq(worldArticleTags.articleId, id)),
      getDb()
        .select({ characterId: worldCharacterLinks.characterId })
        .from(worldCharacterLinks)
        .innerJoin(characters, eq(characters.id, worldCharacterLinks.characterId))
        .where(
          and(
            eq(worldCharacterLinks.articleId, id),
            eq(characters.campaignId, session.campaign.id),
            or(eq(characters.isHidden, false), eq(characters.ownerId, session.user.id)),
          ),
        ),
      getDb()
        .select({ itemId: worldItemLinks.itemId })
        .from(worldItemLinks)
        .where(eq(worldItemLinks.articleId, id)),
      loadWorldArticleOptions(session.campaign.id, viewer),
      loadWorldRaceOptions(session.campaign.id, viewer),
      loadWorldTagOptions(session.campaign.id),
      loadWorldCharacterOptions(session.campaign.id, viewer),
      loadWorldItemOptions(session.campaign.id),
    ]);

  const initial = worldArticleToInput(article);
  // Do not put hidden parent/race identifiers into the form or RSC payload.
  const visibleArticleIds = new Set(articles.map((row) => row.id));
  const hiddenParent = Boolean(initial.parentId && !visibleArticleIds.has(initial.parentId));
  if (hiddenParent) initial.parentId = null;
  if (initial.raceId && !visibleArticleIds.has(initial.raceId)) initial.raceId = null;
  initial.tagIds = tagRows.filter((row) => tags.some((tag) => tag.id === row.tagId)).map((row) => row.tagId);
  initial.characterIds = characterRows.map((row) => row.characterId);
  initial.itemIds = itemRows.filter((row) => itemOptions.some((item) => item.id === row.itemId)).map((row) => row.itemId);
  initial.deityIds = relationRows
    .filter((row) => row.kind === "DEITY")
    .map((row) => row.targetId);
  initial.habitatIds = relationRows
    .filter((row) => row.kind === "HABITAT")
    .map((row) => row.targetId);
  initial.relatedIds = relationRows
    .filter((row) => row.kind === "RELATED")
    .map((row) => row.targetId);

  const canDelete = canDeleteWorldArticle(viewer, article);
  const hasChildren = canDelete && (await countWorldChildren(id)) > 0;
  return (
    <div className="space-y-5">
      <div>
        <Link href={`/world/${article.id}`} className="text-sm text-zinc-400 transition hover:text-zinc-200">
          ← К статье
        </Link>
        <div className="mt-3"><ChapterLabel href="/world" /></div>
        <h1 className="mt-2 break-words font-serif text-3xl font-semibold leading-tight sm:text-4xl">
          Редактирование: {article.title}
        </h1>
      </div>

      <WorldArticleForm
        initial={initial}
        mode="edit"
        articleId={article.id}
        options={{ articles, races, tags, characters: characterOptions, items: itemOptions }}
        canCreateSecret={session.role === "DM"}
        canChangeVisibility={canChangeWorldVisibility(viewer, article)}
        preserveParent={hiddenParent}
        revision={article.updatedAt.toISOString()}
      />
      {canDelete && <section className="rounded border border-line bg-panel p-4">
        <h2 className="font-serif text-xl font-semibold">Удаление статьи</h2>
        {hasChildren ? <><button type="button" disabled className="mt-2 rounded border border-danger/30 px-3 py-2 text-sm text-danger-ink opacity-60">Удалить статью</button><p className="mt-2 text-sm text-muted">Сначала удалите или перенесите дочерние статьи.</p></> :
          <form action={deleteWorldArticleAction} className="mt-3"><input type="hidden" name="id" value={id} /><ConfirmDeleteButton message="Удалить статью? Действие необратимо." className="rounded border border-danger/30 bg-danger/10 px-3 py-2 text-sm text-danger-ink">Удалить статью</ConfirmDeleteButton></form>}
      </section>}
    </div>
  );
}
