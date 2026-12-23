import { cardName } from "@/lib/card";
import { and, asc, eq, inArray, or, sql, type SQL } from "drizzle-orm";
import { getDb } from "@/db";
import {
  characters,
  items,
  worldArticleTags,
  worldArticles,
  worldTags,
  type Role,
  type WorldArticle,
  type WorldArticleType,
  type WorldVisibility,
} from "@/db/schema";
import { worldPlainText } from "./world-text";
import { textExcerpt } from "./dates";
import { canReadWorldVisibility, visibleWorldHierarchy, worldPathFromOptions, WORLD_TREE_ORDER, WORLD_TREE_TYPES } from "./world-meta";

export * from "./world-meta";

type Viewer = { userId: string; role: Role };

export type WorldTreeRow = {
  id: string;
  title: string;
  type: WorldArticleType;
  parentId: string | null;
};

export type WorldTreeNode = WorldTreeRow & { children: WorldTreeNode[] };

/** Читать статью может любой, кому она видна: публичную — все, черновик — автор и мастер. */
export function canReadWorldArticle(
  viewer: Viewer,
  article: Pick<WorldArticle, "createdBy" | "visibility">,
): boolean {
  return canReadWorldVisibility(viewer, article);
}

/** Править текст может любой, кому статья видна. */
export function canEditWorldArticle(
  viewer: Viewer,
  article: Pick<WorldArticle, "createdBy" | "visibility">,
): boolean {
  return canReadWorldArticle(viewer, article);
}

/** Удалять статью может автор или мастер. */
export function canDeleteWorldArticle(
  viewer: Viewer,
  article: Pick<WorldArticle, "createdBy">,
): boolean {
  return viewer.role === "DM" || article.createdBy === viewer.userId;
}

/** Менять видимость может автор или мастер. */
export function canChangeWorldVisibility(
  viewer: Viewer,
  article: Pick<WorldArticle, "createdBy">,
): boolean {
  return viewer.role === "DM" || article.createdBy === viewer.userId;
}

/** Секретную статью создаёт только мастер. */
export function canCreateWorldVisibility(viewer: Viewer, visibility: WorldVisibility): boolean {
  return visibility !== "SECRET" || viewer.role === "DM";
}

export function canManageWorldTags(viewer: Viewer): boolean {
  return viewer.role === "DM";
}

/**
 * Видимые статьи: публичные всем, черновики — автору и мастеру,
 * секреты — только мастеру. Для мастера фильтра нет.
 */
export function worldVisibilityFilter(viewer: Viewer | { userId: SQL<string>; role: SQL<Role> }) {
  if (viewer.role === "DM") {
    return undefined;
  }

  return or(
    typeof viewer.role === "string" ? undefined : sql`${viewer.role} = 'DM'`,
    eq(worldArticles.visibility, "PUBLIC"),
    and(eq(worldArticles.visibility, "DRAFT"), eq(worldArticles.createdBy, viewer.userId)),
  );
}

export function worldExcerpt(text: string, max = 180): string {
  return textExcerpt(worldPlainText(text), max);
}

const dateFormatter = new Intl.DateTimeFormat("ru-RU", {
  day: "numeric",
  month: "short",
  year: "numeric",
});

const dateTimeFormatter = new Intl.DateTimeFormat("ru-RU", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

export function formatWorldDate(value: Date): string {
  return dateFormatter.format(value);
}

export function formatWorldDateTime(value: Date): string {
  return dateTimeFormatter.format(value);
}

/** Все доступные статьи для выбора родителя, расы и связей. */
export async function loadWorldArticleOptions(campaignId: string, viewer: Viewer) {
  const rows = await getDb()
    .select({ id: worldArticles.id, title: worldArticles.title, type: worldArticles.type,
      parentId: worldArticles.parentId, raceId: worldArticles.raceId })
    .from(worldArticles)
    .where(and(eq(worldArticles.campaignId, campaignId), worldVisibilityFilter(viewer)))
    .orderBy(asc(worldArticles.title));
  return visibleWorldHierarchy(rows);
}

export async function loadWorldRaceOptions(campaignId: string, viewer: Viewer) {
  return getDb()
    .select({ id: worldArticles.id, title: worldArticles.title })
    .from(worldArticles)
    .where(
      and(
        eq(worldArticles.campaignId, campaignId),
        eq(worldArticles.type, "RACE"),
        worldVisibilityFilter(viewer),
      ),
    )
    .orderBy(asc(worldArticles.title));
}

export async function loadWorldTagOptions(campaignId: string) {
  return getDb()
    .select({ id: worldTags.id, name: worldTags.name })
    .from(worldTags)
    .where(eq(worldTags.campaignId, campaignId))
    .orderBy(asc(worldTags.name));
}

export async function loadWorldTagsWithCounts(campaignId: string) {
  return getDb()
    .select({
      id: worldTags.id,
      name: worldTags.name,
      count: sql<number>`count(${worldArticleTags.articleId})::int`,
    })
    .from(worldTags)
    .leftJoin(worldArticleTags, eq(worldArticleTags.tagId, worldTags.id))
    .where(eq(worldTags.campaignId, campaignId))
    .groupBy(worldTags.id, worldTags.name)
    .orderBy(asc(worldTags.name));
}

/** Персонажи кампании, которых можно связать со статьёй. */
export async function loadWorldCharacterOptions(campaignId: string, viewer: Viewer) {
  return getDb()
    .select({ id: characters.id, name: cardName, kind: characters.kind })
    .from(characters)
    .where(
      and(
        eq(characters.campaignId, campaignId),
        or(eq(characters.isHidden, false), eq(characters.ownerId, viewer.userId)),
      ),
    )
    .orderBy(asc(cardName));
}

export async function loadWorldItemOptions(campaignId: string) {
  return getDb()
    .select({ id: items.id, name: items.name, kind: items.kind })
    .from(items)
    .where(eq(items.campaignId, campaignId))
    .orderBy(asc(items.name));
}

/** Заголовки видимых статей — для автоссылок в тексте. */
export async function loadWorldTitleOptions(campaignId: string, viewer: Viewer) {
  return getDb()
    .select({ id: worldArticles.id, title: worldArticles.title })
    .from(worldArticles)
    .where(and(eq(worldArticles.campaignId, campaignId), worldVisibilityFilter(viewer)))
    .orderBy(asc(worldArticles.title));
}

export async function loadWorldTreeRows(campaignId: string, viewer: Viewer) {
  return getDb()
    .select({
      id: worldArticles.id,
      title: worldArticles.title,
      type: worldArticles.type,
      parentId: worldArticles.parentId,
    })
    .from(worldArticles)
    .where(
      and(
        eq(worldArticles.campaignId, campaignId),
        inArray(worldArticles.type, WORLD_TREE_TYPES),
        worldVisibilityFilter(viewer),
      ),
    )
    .orderBy(asc(worldArticles.title));
}

function compareTreeNodes(first: WorldTreeNode, second: WorldTreeNode): number {
  const order = WORLD_TREE_ORDER[first.type] - WORLD_TREE_ORDER[second.type];

  return order !== 0 ? order : first.title.localeCompare(second.title, "ru");
}

/** Собирает лес деревьев: расы — корни, остальные — по родителю. */
export function buildWorldTree(rows: WorldTreeRow[]): WorldTreeNode[] {
  const nodes = new Map<string, WorldTreeNode>();

  for (const row of rows) {
    nodes.set(row.id, { ...row, children: [] });
  }

  // A node has at most one parent. Mark just the cycle, never the path
  // leading into it. As before every member of a cycle becomes a root.
  const done = new Set<string>();
  const cyclic = new Set<string>();
  for (const start of nodes.keys()) {
    if (done.has(start)) continue;
    const chain = new Map<string, number>();
    let id: string | null = start;
    while (id && nodes.has(id) && !done.has(id) && !chain.has(id)) {
      chain.set(id, chain.size);
      id = nodes.get(id)!.parentId;
    }
    const cycleStart = id ? chain.get(id) : undefined;
    for (const [member, index] of chain) {
      done.add(member);
      if (cycleStart !== undefined && index >= cycleStart) cyclic.add(member);
    }
  }
  const roots: WorldTreeNode[] = [];
  for (const node of nodes.values()) {
    const parent = node.parentId && nodes.get(node.parentId);
    if (parent && !cyclic.has(node.id)) parent.children.push(node);
    else roots.push(node);
  }
  roots.sort(compareTreeNodes);
  for (const node of nodes.values()) {
    if (node.children.length > 1) node.children.sort(compareTreeNodes);
  }
  return roots;
}

/** Путь от корня до статьи для хлебных крошек. Невидимые предки обрывают путь. */
export async function loadWorldPath(campaignId: string, viewer: Viewer, articleId: string) {
  const rows = await getDb()
    .select({
      id: worldArticles.id,
      title: worldArticles.title,
      parentId: worldArticles.parentId,
    })
    .from(worldArticles)
    .where(and(eq(worldArticles.campaignId, campaignId), worldVisibilityFilter(viewer)));

  return worldPathFromOptions(rows, articleId);
}

export async function loadWorldChildren(campaignId: string, viewer: Viewer, parentId: string) {
  return getDb()
    .select({ id: worldArticles.id, title: worldArticles.title, type: worldArticles.type })
    .from(worldArticles)
    .where(
      and(
        eq(worldArticles.campaignId, campaignId),
        eq(worldArticles.parentId, parentId),
        worldVisibilityFilter(viewer),
      ),
    )
    .orderBy(asc(worldArticles.title));
}

/** Все дочерние статьи, включая невидимые: они тоже блокируют удаление. */
export async function countWorldChildren(parentId: string): Promise<number> {
  const [row] = await getDb()
    .select({ count: sql<number>`count(*)::int` })
    .from(worldArticles)
    .where(eq(worldArticles.parentId, parentId));

  return row?.count ?? 0;
}

// Follow only the proposed parent's chain. UNION removes repeated vertices in
// old, malformed cycles. Hidden ancestors count, but never leave the database.
export function worldAncestorCheck(campaignId:string, ancestorId:string, candidateId:string) {
  return sql<boolean>`exists (
    with recursive path(id,parent_id) as (
      select a.id,a.parent_id from ${worldArticles} a
      where a.campaign_id=${campaignId} and a.id=${candidateId}
      union
      select a.id,a.parent_id from ${worldArticles} a
      join path p on a.id=p.parent_id where a.campaign_id=${campaignId}
    )
    select 1 from path where id=${ancestorId}
  )`;
}

/** Проверка, что кандидат в родители не является потомком текущей статьи. */
export async function isWorldDescendant(
  campaignId: string,
  _viewer: Viewer,
  ancestorId: string,
  candidateId: string,
): Promise<boolean> {
  const [row] = await getDb().execute<{found:boolean}>(
    sql`select ${worldAncestorCheck(campaignId,ancestorId,candidateId)} as found`);
  return row.found;
}
