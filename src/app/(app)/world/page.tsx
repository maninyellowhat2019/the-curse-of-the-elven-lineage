import { ChapterLabel } from "@/components/folio";
import type { Metadata } from "next";
import Link from "next/link";
import { and, desc, eq, ilike, or, sql } from "drizzle-orm";
import { Plus, Search } from "lucide-react";
import { getDb } from "@/db";
import { users, worldArticles } from "@/db/schema";
import { requireSession } from "@/lib/auth";
import {
  buildWorldTree,
  formatWorldDateTime,
  isWorldArticleType,
  loadWorldRaceOptions,
  loadWorldTagOptions,
  loadWorldTreeRows,
  WORLD_TYPE_LABEL,
  WORLD_TYPE_ORDER,
  worldExcerpt,
  worldVisibilityFilter,
} from "@/lib/world";
import { WorldTypeBadge, WorldTypeIcon, WorldVisibilityBadge } from "@/components/world/world-badge";
import { WorldTree } from "@/components/world/world-tree";

export const metadata: Metadata = { title: "Мир" };

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const inputClass =
  "w-full rounded-xl border border-line bg-panel-2 px-3 py-2 text-sm text-zinc-100 outline-none transition placeholder:text-zinc-600 focus:border-accent/60 focus:ring-2 focus:ring-accent/15";

function SearchForm({
  query,
  type,
  raceId,
  tagId,
  races,
  tags,
  hasFilters,
}: {
  query: string;
  type: string | null;
  raceId: string | null;
  tagId: string | null;
  races: { id: string; title: string }[];
  tags: { id: string; name: string }[];
  hasFilters: boolean;
}) {
  return (
    <form
      method="get"
      action="/world"
      className="space-y-2 rounded-2xl border border-line bg-panel p-3 sm:p-4"
    >
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-zinc-500" />
        <input
          type="search"
          name="q"
          defaultValue={query}
          placeholder="Поиск по названию, описанию и тексту"
          className={`${inputClass} pl-9`}
        />
      </div>

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        <select name="type" defaultValue={type ?? ""} className={inputClass} aria-label="Тип статьи">
          <option value="">Все типы</option>
          {WORLD_TYPE_ORDER.map((item) => (
            <option key={item} value={item}>
              {WORLD_TYPE_LABEL[item]}
            </option>
          ))}
        </select>

        <select name="race" defaultValue={raceId ?? ""} className={inputClass} aria-label="Раса">
          <option value="">Все расы</option>
          {races.map((race) => (
            <option key={race.id} value={race.id}>
              {race.title}
            </option>
          ))}
        </select>

        <select name="tag" defaultValue={tagId ?? ""} className={inputClass} aria-label="Тег">
          <option value="">Все теги</option>
          {tags.map((tag) => (
            <option key={tag.id} value={tag.id}>
              {tag.name}
            </option>
          ))}
        </select>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="submit"
          className="rounded-xl bg-accent px-4 py-2 text-sm font-semibold text-action-ink transition hover:bg-accent/90"
        >
          Найти
        </button>
        {hasFilters ? (
          <Link
            href="/world"
            className="rounded-xl border border-line bg-panel-2 px-4 py-2 text-sm text-zinc-300 transition hover:border-accent/40"
          >
            Сбросить
          </Link>
        ) : null}
      </div>
    </form>
  );
}

export default async function WorldPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; type?: string; race?: string; tag?: string }>;
}) {
  const session = await requireSession();

  if (!session.campaign) {
    return <p className="text-sm text-zinc-400">Кампания не найдена.</p>;
  }

  const params = await searchParams;
  const viewer = { userId: session.user.id, role: session.role };
  const query = (params.q ?? "").trim().slice(0, 100);
  const type = isWorldArticleType(params.type) ? params.type : null;
  const raceId = params.race && UUID_PATTERN.test(params.race) ? params.race : null;
  const tagId = params.tag && UUID_PATTERN.test(params.tag) ? params.tag : null;

  const races = await loadWorldRaceOptions(session.campaign.id, viewer);
  const tags = await loadWorldTagOptions(session.campaign.id);
  const treeRows = await loadWorldTreeRows(session.campaign.id, viewer);
  const tree = buildWorldTree(treeRows);

  const raceById = new Map(races.map((race) => [race.id, race.title]));
  const conditions = [eq(worldArticles.campaignId, session.campaign.id)];
  const visibility = worldVisibilityFilter(viewer);

  if (visibility) {
    conditions.push(visibility);
  }

  if (query) {
    const pattern = `%${query.replace(/[\\%_]/g, "\\$&")}%`;
    conditions.push(
      or(
        ilike(worldArticles.title, pattern),
        ilike(worldArticles.summary, pattern),
        ilike(worldArticles.body, pattern),
      )!,
    );
  }

  if (type) {
    conditions.push(eq(worldArticles.type, type));
  }

  if (raceId) {
    conditions.push(
      or(
        eq(worldArticles.raceId, raceId),
        sql`exists (
          select 1 from world_relations wr
          where wr.source_id = ${worldArticles.id}
            and wr.kind = 'HABITAT'
            and wr.target_id = ${raceId}
        )`,
      )!,
    );
  }

  if (tagId) {
    conditions.push(
      sql`exists (
        select 1 from world_article_tags wat
        where wat.article_id = ${worldArticles.id}
          and wat.tag_id = ${tagId}
      )`,
    );
  }

  const rows = await getDb()
    .select({
      id: worldArticles.id,
      title: worldArticles.title,
      type: worldArticles.type,
      visibility: worldArticles.visibility,
      summary: worldArticles.summary,
      bodyExcerpt: sql<string>`left(${worldArticles.body}, 400)`,
      coverUrl: worldArticles.coverUrl,
      raceId: worldArticles.raceId,
      updatedAt: worldArticles.updatedAt,
      authorName: users.displayName,
    })
    .from(worldArticles)
    .innerJoin(users, eq(users.id, worldArticles.createdBy))
    .where(and(...conditions))
    .orderBy(desc(worldArticles.updatedAt))
    .limit(200);

  const hasFilters = Boolean(query || type || raceId || tagId);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <ChapterLabel href="/world" />
          <h1 className="font-serif text-3xl font-semibold leading-tight sm:text-4xl">Мир</h1>
          <p className="mt-1 text-sm text-zinc-400">
            Общая вики кампании: расы, государства, боги, история и существа.
          </p>
        </div>

        <Link
          href="/world/new"
          className="inline-flex items-center gap-2 rounded-xl bg-accent px-4 py-2 text-sm font-semibold text-action-ink transition hover:bg-accent/90"
        >
          <Plus className="size-4" />
          Новая статья
        </Link>
      </div>

      <div className="lg:grid lg:grid-cols-[260px_minmax(0,1fr)] lg:items-start lg:gap-6">
        <aside className="hidden lg:block">
          <div className="sticky top-6 rounded-2xl border border-line bg-panel p-3">
            <h2 className="mb-2 px-1 text-xs font-medium uppercase tracking-wide text-zinc-400">
              Дерево мира
            </h2>
            <WorldTree nodes={tree} />
          </div>
        </aside>

        <div className="space-y-4">
          <details className="rounded-2xl border border-line bg-panel p-3 lg:hidden">
            <summary className="cursor-pointer text-sm font-medium text-zinc-300 [&::-webkit-details-marker]:hidden">
              Дерево мира
            </summary>
            <div className="mt-2">
              <WorldTree nodes={tree} />
            </div>
          </details>

          <SearchForm
            query={query}
            type={type}
            raceId={raceId}
            tagId={tagId}
            races={races}
            tags={tags}
            hasFilters={hasFilters}
          />

          <p className="text-xs text-zinc-500">
            Найдено статей: {rows.length}
            {rows.length === 200 ? " (показаны первые 200)" : ""}
          </p>

          {rows.length === 0 ? (
            <div className="rounded-2xl border border-line bg-panel p-6 text-center">
              <p className="text-sm text-zinc-400">
                {hasFilters
                  ? "По этим условиям ничего не найдено."
                  : "В мире пока нет статей."}
              </p>
              <Link
                href={hasFilters ? "/world" : "/world/new"}
                className="mt-3 inline-flex items-center gap-2 rounded-xl border border-line bg-panel-2 px-4 py-2 text-sm text-zinc-300 transition hover:border-accent/40"
              >
                {hasFilters ? "Сбросить фильтры" : "Создать первую статью"}
              </Link>
            </div>
          ) : (
            <ul className="space-y-2">
              {rows.map((row) => {
                const raceName = row.raceId ? raceById.get(row.raceId) : null;
                const excerpt = worldExcerpt(row.summary || row.bodyExcerpt);

                return (
                  <li key={row.id}>
                    <Link
                      href={`/world/${row.id}`}
                      className="flex gap-3 rounded-2xl border border-line bg-panel p-3 transition hover:border-accent/40 sm:gap-4 sm:p-4"
                    >
                      {row.coverUrl ? (
                        <img
                          src={row.coverUrl}
                          alt=""
                          loading="lazy"
                          className="size-20 shrink-0 rounded-xl object-cover sm:size-24"
                        />
                      ) : (
                        <div className="flex size-20 shrink-0 items-center justify-center rounded-xl border border-line bg-panel-2 text-zinc-600 sm:size-24">
                          <WorldTypeIcon type={row.type} className="size-7" />
                        </div>
                      )}

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <WorldTypeBadge type={row.type} />
                          <WorldVisibilityBadge visibility={row.visibility} />
                        </div>

                        <h2 className="mt-1.5 truncate text-base font-semibold tracking-tight text-zinc-100">
                          {row.title}
                        </h2>

                        {excerpt ? (
                          <p className="mt-1 line-clamp-2 text-sm text-zinc-400">{excerpt}</p>
                        ) : null}

                        <p className="mt-2 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs text-zinc-500">
                          {raceName ? (
                            <>
                              <span>Раса: {raceName}</span>
                              <span aria-hidden>·</span>
                            </>
                          ) : null}
                          <span>{row.authorName}</span>
                          <span aria-hidden>·</span>
                          <span>{formatWorldDateTime(row.updatedAt)}</span>
                        </p>
                      </div>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
