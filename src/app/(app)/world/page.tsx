import { Thumbnail } from "@/components/thumbnail";
import {FilterForm,FilterButton} from "@/components/filter-form";
import { mediaUrl } from "@/lib/media-url";
import { ChapterLabel } from "@/components/folio";
import type { Metadata } from "next";
import Link from "@/components/navigation-progress";
import { and, asc, desc, eq, ilike, inArray, or, sql } from "drizzle-orm";
import { Plus, Search, Tags } from "lucide-react";
import { getDb } from "@/db";
import { users, worldArticles, worldRelations } from "@/db/schema";
import { requireSession } from "@/lib/auth";
import {
  buildWorldTree,
  formatWorldDateTime,
  worldTypeFromUrl,
  worldRaceScope,
  isWorldId,
  WORLD_TYPE_LABEL,
  WORLD_CATEGORY_LABEL,
  WORLD_TYPE_ORDER,
  WORLD_TREE_TYPES,
  worldExcerpt,
  worldVisibilityFilter,
} from "@/lib/world";
import { loadWorldIndexOptions, worldRead } from "@/lib/world-read";
import { WorldTypeBadge, WorldTypeIcon, WorldVisibilityBadge } from "@/components/world/world-badge";
import { WorldTree } from "@/components/world/world-tree";
import { WorldLinkPending } from "@/components/world/world-link-pending";

export const metadata: Metadata = { title: "Мир" };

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
    <FilterForm key={JSON.stringify([query,type,raceId,tagId])}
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
          aria-label="Поиск по названию, описанию и тексту"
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
        <FilterButton
          type="submit"
          className="rounded-xl bg-accent px-4 py-2 text-sm font-semibold text-action-ink transition hover:bg-accent/90"
        >
          Найти
        </FilterButton>
        {hasFilters ? (
          <Link prefetch={false}
            href="/world"
            className="rounded-xl border border-line bg-panel-2 px-4 py-2 text-sm text-zinc-300 transition hover:border-accent/40"
          >
            Сбросить
          </Link>
        ) : null}
      </div>
    </FilterForm>
  );
}

export default async function WorldPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; type?: string; race?: string; tag?: string; page?: string }>;
}) {
  const session = await requireSession();

  if (!session.campaign) {
    return <p className="text-sm text-zinc-400">Кампания не найдена.</p>;
  }

  const params = await searchParams;
  const viewer = { userId: session.user.id, role: session.role };
  const query = typeof params.q === "string" ? params.q.trim().slice(0, 100) : "";
  const type = worldTypeFromUrl(params.type);
  const raceId = isWorldId(params.race) ? params.race : null;
  const tagId = isWorldId(params.tag) ? params.tag : null;

  const optionsPromise=loadWorldIndexOptions(session.campaign.id,viewer);
  const pageSize=24;
  const requestedPage=typeof params.page==="string"&&/^\d+$/.test(params.page)?Math.min(10000,Math.max(1,Number(params.page))):1;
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
    // Do not accept guessed hidden race IDs; include the race itself, its visible
    // geographical descendants and bestiary articles with visible habitats there.
    const scope = worldRaceScope((await optionsPromise).articles, raceId);
    conditions.push(scope.articleIds.length ? or(
      inArray(worldArticles.id, scope.articleIds),
      and(eq(worldArticles.type, "BESTIARY"), inArray(worldArticles.id,
        getDb().select({ id: worldRelations.sourceId }).from(worldRelations)
          .where(and(eq(worldRelations.kind, "HABITAT"), inArray(worldRelations.targetId, scope.habitatIds))))),
    )! : sql`false`);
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

  function listUrl(changes: { type?: string | null; page?: number } = {}) {
    const search = new URLSearchParams();
    if (query) search.set("q", query);
    const selectedType = changes.type === undefined ? type : changes.type;
    if (selectedType) search.set("type", selectedType);
    if (raceId) search.set("race", raceId);
    if (tagId) search.set("tag", tagId);
    if (changes.page && changes.page > 1) search.set("page", String(changes.page));
    return `/world${search.size ? `?${search}` : ""}`;
  }

  const fetchPage=(page:number)=>worldRead("index.articles", () => getDb()
    .select({
      id: worldArticles.id,
      title: worldArticles.title,
      type: worldArticles.type,
      visibility: worldArticles.visibility,
      summary: worldArticles.summary,
      bodyExcerpt: sql<string>`case when trim(${worldArticles.summary})<>'' then '' else left(regexp_replace(${worldArticles.body}, ${String.raw`\[\[([^\[\]|]+)\|ref-[a-f0-9]{12}\]\]`}, ${String.raw`\1`}, 'g'), 400) end`,
      hasCover: sql<boolean>`(${worldArticles.coverUrl} <> '' or jsonb_array_length(${worldArticles.images}) > 0)`,
      raceId: worldArticles.raceId,
      parentId: worldArticles.parentId,
      updatedAt: worldArticles.updatedAt,
      authorName: users.displayName,
    })
    .from(worldArticles)
    .innerJoin(users, eq(users.id, worldArticles.createdBy))
    .where(and(...conditions))
    .orderBy(desc(worldArticles.updatedAt), asc(worldArticles.id))
    .limit(pageSize).offset((page - 1) * pageSize));
  const [[countRow],initialRows,{races,tags,articles:articleOptions}]=await Promise.all([
    worldRead("index.count",()=>getDb().select({count:sql<number>`count(*)::int`}).from(worldArticles).where(and(...conditions))),
    fetchPage(requestedPage),
    optionsPromise
  ]);
  const total=countRow?.count??0,pageCount=Math.max(1,Math.ceil(total/pageSize)),page=Math.min(requestedPage,pageCount);
  const rows=page===requestedPage?initialRows:await fetchPage(page);
  const tree=buildWorldTree(articleOptions.filter(row=>WORLD_TREE_TYPES.includes(row.type)));
  const articleById=new Map(articleOptions.map(article=>[article.id,article]));
  const raceById=new Map(races.map(race=>[race.id,race.title]));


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

        <div className="flex flex-wrap items-center gap-2">
          {session.role === "DM" && <Link prefetch={false} href="/world/tags" className="inline-flex items-center gap-2 rounded-xl border border-line bg-panel-2 px-4 py-2 text-sm text-ink hover:border-accent/60"><Tags className="size-4" /> Теги мира</Link>}
        <Link prefetch={false}
          href={type ? `/world/new?type=${type}` : "/world/new"}
          className="inline-flex items-center gap-2 rounded-xl bg-accent px-4 py-2 text-sm font-semibold text-action-ink transition hover:bg-accent/90"
        >
          <Plus className="size-4" />
          Новая статья <WorldLinkPending />
        </Link>
        </div>
      </div>

      <nav aria-label="Разделы энциклопедии" className="flex flex-wrap gap-2">
        {[null, ...WORLD_TYPE_ORDER].map((kind) => <Link prefetch={false} key={kind ?? "all"} href={listUrl({ type: kind })}
          aria-current={type === kind ? "page" : undefined}
          className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs transition ${type === kind ? "border-accent bg-accent-soft text-accent" : "border-line text-muted hover:border-accent hover:text-ink"}`}>
          {kind && <WorldTypeIcon type={kind} className="size-3.5" />}{kind ? WORLD_CATEGORY_LABEL[kind] : "Все статьи"}
        </Link>)}
      </nav>
      <div className="lg:grid lg:grid-cols-[260px_minmax(0,1fr)] lg:items-start lg:gap-6">
        <aside className="hidden lg:block">
          <div className="folio-frame sticky top-6 max-h-[calc(100dvh-3rem)] overflow-y-auto rounded-2xl border border-line bg-panel p-3">
            <h2 className="mb-2 px-1 font-serif text-2xl font-semibold text-ink">
              Дерево мира
            </h2>
            <WorldTree nodes={tree} />
          </div>
        </aside>

        <div className="space-y-4">
          <details className="folio-frame rounded-2xl border border-line bg-panel p-3 lg:hidden">
            <summary className="cursor-pointer text-sm font-medium text-zinc-300 [&::-webkit-details-marker]:hidden">
              Дерево мира
            </summary>
            <div className="mt-2 max-h-[60dvh] overflow-auto">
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
            Найдено статей: {total}{total > pageSize ? ` · страница ${page} из ${pageCount}` : ""}
          </p>

          {rows.length === 0 ? (
            <div className="rounded-2xl border border-line bg-panel p-6 text-center">
              <p className="text-sm text-zinc-400">
                {hasFilters
                  ? "По этим условиям ничего не найдено."
                  : "В мире пока нет статей."}
              </p>
              <Link prefetch={false}
                href={hasFilters ? "/world" : "/world/new"}
                className="mt-3 inline-flex items-center gap-2 rounded-xl border border-line bg-panel-2 px-4 py-2 text-sm text-zinc-300 transition hover:border-accent/40"
              >
                {hasFilters ? "Сбросить фильтры" : "Создать первую статью"} <WorldLinkPending />
              </Link>
            </div>
          ) : (
            <ul className="space-y-2">
              {rows.map((row) => {
                const raceName = row.raceId ? raceById.get(row.raceId) : null;
                const parentName = row.parentId ? articleById.get(row.parentId)?.title : null;
                const excerpt = worldExcerpt(row.summary || row.bodyExcerpt);

                return (
                  <li key={row.id}>
                    <Link prefetch={false}
                      href={`/world/${row.id}`}
                      className="folio-frame flex gap-3 rounded-2xl border border-line bg-panel p-3 transition hover:border-accent/70 sm:gap-4 sm:p-4"
                    >
                      {row.hasCover ? (
                        <Thumbnail
                          src={mediaUrl("world",row.id,"cover","thumb",row.updatedAt)}
                          alt=""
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

                        <h2 className="mt-1.5 break-words font-serif text-2xl font-semibold leading-tight text-ink">
                          {row.title} <WorldLinkPending />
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
                          {parentName && parentName !== raceName && <><span>Внутри: {parentName}</span><span aria-hidden>·</span></>}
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
          {pageCount > 1 && <nav aria-label="Страницы списка" className="flex items-center justify-between gap-2 text-sm">
            {page > 1 ? <Link prefetch={false} className="rounded border border-line px-3 py-2 text-accent" href={listUrl({ page: page - 1 })}>← Предыдущая</Link> : <span />}
            <span className="text-muted">{page} / {pageCount}</span>
            {page < pageCount ? <Link prefetch={false} className="rounded border border-line px-3 py-2 text-accent" href={listUrl({ page: page + 1 })}>Следующая →</Link> : <span />}
          </nav>}
        </div>
      </div>
    </div>
  );
}
