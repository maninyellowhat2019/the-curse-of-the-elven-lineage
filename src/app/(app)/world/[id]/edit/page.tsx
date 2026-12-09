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
  loadWorldArticleOptions,
  loadWorldCharacterOptions,
  loadWorldItemOptions,
  loadWorldRaceOptions,
  loadWorldTagOptions,
  worldVisibilityFilter,
} from "@/lib/world";
import { worldArticleToInput } from "@/lib/world-input";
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
  initial.tagIds = tagRows.map((row) => row.tagId);
  initial.characterIds = characterRows.map((row) => row.characterId);
  initial.itemIds = itemRows.map((row) => row.itemId);
  initial.deityIds = relationRows
    .filter((row) => row.kind === "DEITY")
    .map((row) => row.targetId);
  initial.habitatIds = relationRows
    .filter((row) => row.kind === "HABITAT")
    .map((row) => row.targetId);
  initial.relatedIds = relationRows
    .filter((row) => row.kind === "RELATED")
    .map((row) => row.targetId);

  return (
    <div className="space-y-5">
      <div>
        <Link href={`/world/${article.id}`} className="text-sm text-zinc-400 transition hover:text-zinc-200">
          ← К статье
        </Link>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight">
          Редактирование: {article.title}
        </h1>
      </div>

      <WorldArticleForm
        initial={initial}
        mode="edit"
        articleId={article.id}
        options={{ articles, races, tags, characters: characterOptions, items: itemOptions }}
        canCreateSecret={session.role === "DM"}
      />
    </div>
  );
}
