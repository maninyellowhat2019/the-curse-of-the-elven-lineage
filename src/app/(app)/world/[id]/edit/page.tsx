import {ActionProgress} from "@/components/navigation-progress";
import { galleryUrls } from "@/lib/media-url";
import { ChapterLabel } from "@/components/folio";
import type { Metadata } from "next";
import Link from "@/components/navigation-progress";
import { notFound } from "next/navigation";
import { and, eq, getTableColumns, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { worldArticles } from "@/db/schema";
import { requireSession } from "@/lib/auth";
import {
  canEditWorldArticle,
  canDeleteWorldArticle,
  canChangeWorldVisibility,
  isWorldId,
  worldVisibilityFilter,
} from "@/lib/world";
import { loadWorldFormOptions, loadWorldArticleLinks, worldRead } from "@/lib/world-read";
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
  const campaignId = session.campaign.id;

  const [article] = await worldRead("edit.record", () => getDb()
    .select({...getTableColumns(worldArticles),coverUrl:sql<string>`''`,images:sql<string[]>`'[]'::jsonb`,imageCount:sql<number>`jsonb_array_length(${worldArticles.images})`})
    .from(worldArticles)
    .where(
      and(
        eq(worldArticles.id, id),
        eq(worldArticles.campaignId, campaignId),
        worldVisibilityFilter(viewer),
      ),
    )
    .limit(1));

  if (!article || !canEditWorldArticle(viewer, article)) {
    notFound();
  }

  const canDelete = canDeleteWorldArticle(viewer, article);
  const [options,links]=await Promise.all([loadWorldFormOptions(campaignId,viewer),loadWorldArticleLinks(campaignId,viewer,id,canDelete)]);
  const relationRows = links.relations.filter((row) => row.sourceId === id);
  const { articles } = options;
  const initial = worldArticleToInput({...article,images:galleryUrls(id,article.imageCount,article.updatedAt)});
  // Do not put hidden parent/race identifiers into the form or RSC payload.
  const visibleArticleIds = new Set(articles.map((row) => row.id));
  initial.inlineLinks=Object.fromEntries(Object.entries(article.inlineLinks).filter(([,target])=>visibleArticleIds.has(target)));
  const hiddenParent = Boolean(initial.parentId && !visibleArticleIds.has(initial.parentId));
  if (hiddenParent) initial.parentId = null;
  if (initial.raceId && !visibleArticleIds.has(initial.raceId)) initial.raceId = null;
  const visibleTags = new Set(options.tags.map(tag => tag.id));
  const visibleItems = new Set(options.items.map(item => item.id));
  initial.tagIds = links.tags.filter(row => visibleTags.has(row.id)).map((row) => row.id);
  initial.characterIds = links.characters.map((row) => row.id);
  initial.itemIds = links.items.filter(row => visibleItems.has(row.id)).map((row) => row.id);
  initial.deityIds = relationRows
    .filter((row) => row.kind === "DEITY")
    .map((row) => row.targetId);
  initial.habitatIds = relationRows
    .filter((row) => row.kind === "HABITAT")
    .map((row) => row.targetId);
  initial.relatedIds = relationRows
    .filter((row) => row.kind === "RELATED")
    .map((row) => row.targetId);

  const hasChildren = links.hasChildren;
  return (
    <div className="space-y-5">
      <div>
        <Link prefetch={false} href={`/world/${article.id}`} className="text-sm text-zinc-400 transition hover:text-zinc-200">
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
        options={options}
        canCreateSecret={session.role === "DM"}
        canChangeVisibility={canChangeWorldVisibility(viewer, article)}
        preserveParent={hiddenParent}
        revision={article.updatedAt.toISOString()}
      />
      {canDelete && <section className="rounded border border-line bg-panel p-4">
        <h2 className="font-serif text-xl font-semibold">Удаление статьи</h2>
        {hasChildren ? <><button type="button" disabled className="mt-2 rounded border border-danger/30 px-3 py-2 text-sm text-danger-ink opacity-60">Удалить статью</button><p className="mt-2 text-sm text-muted">Сначала удалите или перенесите дочерние статьи.</p></> :
          <form action={deleteWorldArticleAction} className="mt-3"><ActionProgress/><input type="hidden" name="id" value={id} /><ConfirmDeleteButton message="Удалить статью? Действие необратимо." className="rounded border border-danger/30 bg-danger/10 px-3 py-2 text-sm text-danger-ink">Удалить статью</ConfirmDeleteButton></form>}
      </section>}
    </div>
  );
}
