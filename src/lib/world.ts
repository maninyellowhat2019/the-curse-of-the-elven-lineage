import { and, asc, eq, inArray, or, sql } from "drizzle-orm";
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
import { textExcerpt } from "./dates";
import { WORLD_TREE_ORDER, WORLD_TREE_TYPES } from "./world-meta";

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
  if (viewer.role === "DM" || article.createdBy === viewer.userId) {
    return true;
  }

  return article.visibility === "PUBLIC";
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
export function worldVisibilityFilter(viewer: Viewer) {
  if (viewer.role === "DM") {
    return undefined;
  }

  return or(
    eq(worldArticles.visibility, "PUBLIC"),
    and(eq(worldArticles.visibility, "DRAFT"), eq(worldArticles.createdBy, viewer.userId)),
  );
}

export function worldExcerpt(text: string, max = 180): string {
  return textExcerpt(text, max);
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
  return getDb()
    .select({
      id: worldArticles.id,
      title: worldArticles.title,
      type: worldArticles.type,
      parentId: worldArticles.parentId,
    })
    .from(worldArticles)
    .where(and(eq(worldArticles.campaignId, campaignId), worldVisibilityFilter(viewer)))
    .orderBy(asc(worldArticles.title));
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
    .select({ id: characters.id, name: characters.name, kind: characters.kind })
    .from(characters)
    .where(
      and(
        eq(characters.campaignId, campaignId),
        or(eq(characters.isHidden, false), eq(characters.ownerId, viewer.userId)),
      ),
    )
    .orderBy(asc(characters.name));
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

  const roots: WorldTreeNode[] = [];

  for (const node of nodes.values()) {
    const parent = node.parentId ? nodes.get(node.parentId) : undefined;

    if (parent) {
      parent.children.push(node);
    } else {
      roots.push(node);
    }
  }

  const sortNodes = (list: WorldTreeNode[]) => {
    list.sort(compareTreeNodes);
    list.forEach((item) => sortNodes(item.children));
  };

  sortNodes(roots);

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

  const byId = new Map(rows.map((row) => [row.id, row]));
  const path: { id: string; title: string }[] = [];
  const seen = new Set<string>();
  let current = byId.get(articleId);

  while (current && !seen.has(current.id) && path.length < 30) {
    seen.add(current.id);
    path.push({ id: current.id, title: current.title });
    current = current.parentId ? byId.get(current.parentId) : undefined;
  }

  return path.reverse();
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

/** Проверка, что кандидат в родители не является потомком текущей статьи. */
export async function isWorldDescendant(
  campaignId: string,
  viewer: Viewer,
  ancestorId: string,
  candidateId: string,
): Promise<boolean> {
  const rows = await getDb()
    .select({ id: worldArticles.id, parentId: worldArticles.parentId })
    .from(worldArticles)
    .where(and(eq(worldArticles.campaignId, campaignId), worldVisibilityFilter(viewer)));

  const byId = new Map(rows.map((row) => [row.id, row.parentId]));
  const seen = new Set<string>();
  let current: string | null = candidateId;

  while (current && !seen.has(current)) {
    if (current === ancestorId) {
      return true;
    }

    seen.add(current);
    current = byId.get(current) ?? null;
  }

  return false;
}
