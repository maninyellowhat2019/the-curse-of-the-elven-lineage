import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { and, asc, eq, or } from "drizzle-orm";
import { Pencil, Trash2 } from "lucide-react";
import { getDb } from "@/db";
import {
  characters,
  items,
  users,
  worldArticleTags,
  worldArticles,
  worldCharacterLinks,
  worldItemLinks,
  worldRelations,
  worldTags,
} from "@/db/schema";
import { requireSession } from "@/lib/auth";
import {
  canDeleteWorldArticle,
  isWorldId,
  WORLD_TYPE_ORDER,
  WORLD_TYPE_LABEL,
  worldParentTypes,
  canEditWorldArticle,
  countWorldChildren,
  formatWorldDateTime,
  loadWorldChildren,
  loadWorldPath,
  loadWorldRaceOptions,
  loadWorldTitleOptions,
  worldVisibilityFilter,
} from "@/lib/world";
import { deleteWorldArticleAction } from "@/lib/actions/world";
import { WorldGallery } from "@/components/world/world-gallery";
import { ChapterLabel } from "@/components/folio";
import { WorldArticleBody } from "@/components/world/world-article-body";
import {
  WorldTypeBadge,
  WorldVisibilityBadge,
} from "@/components/world/world-badge";
import { ConfirmDeleteButton } from "@/components/confirm-delete-button";

export const metadata: Metadata = { title: "Статья мира" };

type LinkItem = { id: string; label: string; hint?: string };

function LinkSection({
  title,
  links,
  hrefPrefix,
}: {
  title: string;
  links: LinkItem[];
  hrefPrefix: string;
}) {
  if (links.length === 0) {
    return null;
  }

  return (
    <section className="folio-frame rounded-2xl border border-line bg-panel p-4 sm:p-5">
      <h2 className="font-serif text-2xl font-semibold text-ink">{title}</h2>
      <ul className="mt-2 flex flex-wrap gap-2">
        {links.map((link) => (
          <li key={link.id} className="min-w-0 max-w-full">
            <Link
              href={`${hrefPrefix}${link.id}`}
              className="inline-flex max-w-full flex-wrap items-center gap-1.5 rounded-xl border border-line bg-panel-2 px-3 py-1.5 text-sm text-zinc-300 transition hover:border-accent/40 hover:text-accent"
            >
              <span className="min-w-0 break-words">{link.label}</span>
              {link.hint ? <span className="text-xs text-zinc-500">{link.hint}</span> : null}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

export default async function WorldArticlePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  const session = await requireSession();

  if (!session.campaign) {
    notFound();
  }

  const { id } = await params;
  if (!isWorldId(id)) notFound();
  const { error } = await searchParams;
  const viewer = { userId: session.user.id, role: session.role };

  const [article] = await getDb()
    .select({
      id: worldArticles.id,
      campaignId: worldArticles.campaignId,
      createdBy: worldArticles.createdBy,
      type: worldArticles.type,
      title: worldArticles.title,
      summary: worldArticles.summary,
      body: worldArticles.body,
      visibility: worldArticles.visibility,
      raceId: worldArticles.raceId,
      images: worldArticles.images,
      createdAt: worldArticles.createdAt,
      updatedAt: worldArticles.updatedAt,
      authorName: users.displayName,
    })
    .from(worldArticles)
    .innerJoin(users, eq(users.id, worldArticles.createdBy))
    .where(
      and(
        eq(worldArticles.id, id),
        eq(worldArticles.campaignId, session.campaign.id),
        worldVisibilityFilter(viewer),
      ),
    )
    .limit(1);

  if (!article) {
    notFound();
  }

  const [deities, habitats, related, tags, characterLinks, itemLinks, children, path, titles, races, totalChildren, incoming] =
    await Promise.all([
      getDb()
        .select({ id: worldArticles.id, title: worldArticles.title })
        .from(worldRelations)
        .innerJoin(worldArticles, eq(worldArticles.id, worldRelations.targetId))
        .where(
          and(
            eq(worldRelations.sourceId, id),
            eq(worldArticles.campaignId, session.campaign.id),
            eq(worldRelations.kind, "DEITY"),
            worldVisibilityFilter(viewer),
          ),
        )
        .orderBy(asc(worldArticles.title)),
      getDb()
        .select({ id: worldArticles.id, title: worldArticles.title })
        .from(worldRelations)
        .innerJoin(worldArticles, eq(worldArticles.id, worldRelations.targetId))
        .where(
          and(
            eq(worldRelations.sourceId, id),
            eq(worldArticles.campaignId, session.campaign.id),
            eq(worldRelations.kind, "HABITAT"),
            worldVisibilityFilter(viewer),
          ),
        )
        .orderBy(asc(worldArticles.title)),
      getDb()
        .select({ id: worldArticles.id, title: worldArticles.title })
        .from(worldRelations)
        .innerJoin(worldArticles, eq(worldArticles.id, worldRelations.targetId))
        .where(
          and(
            eq(worldRelations.sourceId, id),
            eq(worldArticles.campaignId, session.campaign.id),
            eq(worldRelations.kind, "RELATED"),
            worldVisibilityFilter(viewer),
          ),
        )
        .orderBy(asc(worldArticles.title)),
      getDb()
        .select({ id: worldTags.id, name: worldTags.name })
        .from(worldArticleTags)
        .innerJoin(worldTags, eq(worldTags.id, worldArticleTags.tagId))
        .where(and(eq(worldArticleTags.articleId, id), eq(worldTags.campaignId, session.campaign.id)))
        .orderBy(asc(worldTags.name)),
      getDb()
        .select({
          id: characters.id,
          name: characters.name,
          kind: characters.kind,
        })
        .from(worldCharacterLinks)
        .innerJoin(characters, eq(characters.id, worldCharacterLinks.characterId))
        .where(
          and(
            eq(worldCharacterLinks.articleId, id),
            eq(characters.campaignId, session.campaign.id),
            or(eq(characters.isHidden, false), eq(characters.ownerId, session.user.id)),
          ),
        )
        .orderBy(asc(characters.name)),
      getDb()
        .select({ id: items.id, name: items.name, kind: items.kind })
        .from(worldItemLinks)
        .innerJoin(items, eq(items.id, worldItemLinks.itemId))
        .where(and(eq(worldItemLinks.articleId, id), eq(items.campaignId, session.campaign.id)))
        .orderBy(asc(items.name)),
      loadWorldChildren(session.campaign.id, viewer, id),
      loadWorldPath(session.campaign.id, viewer, id),
      loadWorldTitleOptions(session.campaign.id, viewer),
      loadWorldRaceOptions(session.campaign.id, viewer),
      countWorldChildren(id),
      getDb().select({ id: worldArticles.id, title: worldArticles.title, type: worldArticles.type, kind: worldRelations.kind })
        .from(worldRelations).innerJoin(worldArticles, eq(worldArticles.id, worldRelations.sourceId))
        .where(and(eq(worldRelations.targetId, id), eq(worldArticles.campaignId, session.campaign.id), worldVisibilityFilter(viewer)))
        .orderBy(asc(worldArticles.title)),
    ]);

  const raceName = article.raceId
    ? (races.find((race) => race.id === article.raceId)?.title ?? null)
    : null;
  const canEdit = canEditWorldArticle(viewer, article);
  const canDelete = canDeleteWorldArticle(viewer, article);
  const hasChildren = totalChildren > 0;
  const images = Array.isArray(article.images) ? article.images : [];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link href="/world" className="text-sm text-zinc-400 transition hover:text-zinc-200">
          ← Мир
        </Link>

        {canEdit || canDelete ? (
          <div className="flex flex-wrap gap-2">
            {canEdit ? (
              <Link
                href={`/world/${article.id}/edit`}
                className="inline-flex items-center gap-2 rounded-xl border border-line bg-panel-2 px-3 py-2 text-sm text-zinc-300 transition hover:border-accent/40"
              >
                <Pencil className="size-4" />
                Редактировать
              </Link>
            ) : null}

            {canDelete ? (
              hasChildren ? (
                <button
                  type="button"
                  disabled
                  title="Сначала удалите или перенесите дочерние статьи"
                  className="inline-flex items-center gap-2 rounded-xl border border-red-500/20 bg-red-500/5 px-3 py-2 text-sm text-red-300/50"
                >
                  <Trash2 className="size-4" />
                  Удалить
                </button>
              ) : (
                <form action={deleteWorldArticleAction}>
                  <input type="hidden" name="id" value={article.id} />
                  <ConfirmDeleteButton
                    message="Удалить статью? Действие необратимо."
                    className="inline-flex items-center gap-2 rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-300 transition hover:bg-red-500/20"
                  >
                    <Trash2 className="size-4" />
                    Удалить
                  </ConfirmDeleteButton>
                </form>
              )
            ) : null}
          </div>
        ) : null}
      </div>

      {error === "children" ? (
        <p
          role="alert"
          className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300"
        >
          Нельзя удалить статью: сначала удалите или перенесите дочерние статьи.
        </p>
      ) : null}

      {canDelete && hasChildren ? (
        <p className="text-xs text-zinc-500">
          Удаление недоступно, пока у статьи есть дочерние статьи.
        </p>
      ) : null}

      <nav className="flex flex-wrap items-center gap-1 text-xs text-zinc-500">
        <Link href="/world" className="transition hover:text-accent">
          Мир
        </Link>
        {path.map((node, index) => {
          const last = index === path.length - 1;

          return (
            <span key={node.id} className="flex min-w-0 max-w-full items-center gap-1 break-words">
              <span aria-hidden>/</span>
              {last ? (
                <span className="min-w-0 break-words text-zinc-300">{node.title}</span>
              ) : (
                <Link href={`/world/${node.id}`} className="min-w-0 break-words transition hover:text-accent">
                  {node.title}
                </Link>
              )}
            </span>
          );
        })}
      </nav>

      <article className="folio-frame rounded-2xl border border-line bg-panel p-4 sm:p-6">
        <ChapterLabel href="/world" />
        <div className="flex flex-wrap gap-1.5">
          <WorldTypeBadge type={article.type} />
          <WorldVisibilityBadge visibility={article.visibility} />
        </div>

        <h1 className="mt-2 break-words font-serif text-4xl font-semibold leading-tight sm:text-5xl">{article.title}</h1>

        {article.summary.trim() ? (
          <p className="mt-2 text-sm leading-relaxed text-zinc-300">{article.summary}</p>
        ) : null}

        <p className="mt-2 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-sm text-zinc-400">
          <span>Автор: {article.authorName}</span>
          <span aria-hidden>·</span>
          <span className="text-xs text-muted">Создано {formatWorldDateTime(article.createdAt)}</span>
          <span aria-hidden>·</span>
          <span className="text-xs text-zinc-500">
            Обновлено {formatWorldDateTime(article.updatedAt)}
          </span>
          {raceName ? (
            <>
              <span aria-hidden>·</span>
              <Link
                href={`/world?race=${article.raceId}`}
                className="text-xs text-zinc-500 transition hover:text-accent"
              >
                Раса: {raceName}
              </Link>
            </>
          ) : null}
        </p>

        {images.length > 0 && <WorldGallery images={images} title={article.title} />}

        <div className="mt-5 border-t border-line pt-4">
          <WorldArticleBody body={article.body} titles={titles} selfId={article.id} />
        </div>

        {tags.length > 0 ? (
          <div className="mt-4 flex flex-wrap gap-2">
            {tags.map((tag) => (
              <Link
                key={tag.id}
                href={`/world?tag=${tag.id}`}
                className="rounded-full border border-line bg-panel-2 px-3 py-1 text-xs text-zinc-400 transition hover:border-accent/40 hover:text-accent"
              >
                #{tag.name}
              </Link>
            ))}
          </div>
        ) : null}
      </article>

      <LinkSection
        title="Боги"
        links={deities.map((deity) => ({ id: deity.id, label: deity.title }))}
        hrefPrefix="/world/"
      />

      <LinkSection
        title="Места обитания"
        links={habitats.map((place) => ({ id: place.id, label: place.title }))}
        hrefPrefix="/world/"
      />

      <LinkSection
        title="Персонажи"
        links={characterLinks.map((character) => ({
          id: character.id,
          label: character.name,
          hint: character.kind,
        }))}
        hrefPrefix="/characters/"
      />

      <LinkSection
        title="Предметы"
        links={itemLinks.map((item) => ({
          id: item.id,
          label: item.name,
          hint: item.kind,
        }))}
        hrefPrefix="/items/"
      />

      <LinkSection
        title="Связанные статьи"
        links={related.map((item) => ({ id: item.id, label: item.title }))}
        hrefPrefix="/world/"
      />

      <LinkSection title="Обитают здесь" links={incoming.filter((item) => item.kind === "HABITAT" && item.type === "BESTIARY").map((item) => ({ id: item.id, label: item.title }))} hrefPrefix="/world/" />
      <LinkSection title="Упоминают эту статью" links={[...new Map(incoming.filter((item) => item.kind !== "HABITAT").map((item) => [item.id, { id: item.id, label: item.title, hint: WORLD_TYPE_LABEL[item.type] }])).values()]} hrefPrefix="/world/" />
      {article.type === "RACE" && <Link href={`/world?race=${article.id}`} className="inline-flex rounded border border-line bg-panel-2 px-3 py-2 text-sm text-accent hover:border-accent">Все статьи этой расы →</Link>}
      {children.length > 0 || WORLD_TYPE_ORDER.some((type) => worldParentTypes(type).includes(article.type)) ? (
        <section className="folio-frame rounded-2xl border border-line bg-panel p-4 sm:p-5">
          <h2 className="font-serif text-2xl font-semibold text-ink">Внутри</h2>
          <div className="mt-3 flex flex-wrap gap-2">
            {WORLD_TYPE_ORDER.filter((type) => worldParentTypes(type).includes(article.type)).map((type) => <Link key={type} href={`/world/new?type=${type}&parent=${article.id}`} className="rounded border border-line bg-panel-2 px-3 py-2 text-xs text-accent hover:border-accent">+ {WORLD_TYPE_LABEL[type]}</Link>)}
          </div>
          {children.length === 0 && <p className="mt-3 text-sm text-muted">Пока нет доступных дочерних статей.</p>}
          <ul className="mt-2 space-y-1.5">
            {children.map((child) => (
              <li key={child.id}>
                <Link
                  href={`/world/${child.id}`}
                  className="flex flex-wrap items-center gap-2 rounded-xl border border-line bg-panel-2 px-3 py-2 text-sm text-zinc-300 transition hover:border-accent/40 hover:text-accent"
                >
                  <WorldTypeBadge type={child.type} />
                  <span className="min-w-0 break-words">{child.title}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
