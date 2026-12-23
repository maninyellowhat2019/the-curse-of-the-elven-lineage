import { cardName } from "@/lib/card";
import { and, eq, or, sql, type SQL } from "drizzle-orm";
import { getDb } from "@/db";
import {
  characters, items, worldArticles, worldArticleTags, worldCharacterLinks,
  worldItemLinks, worldRelations, worldTags,
  type Role, type WorldArticleType, type WorldRelationKind,
} from "@/db/schema";
import type { EntityKind, ItemKind } from "@/lib/dnd";
import { decodeWorldRows, visibleWorldHierarchy } from "./world-meta";
import { worldVisibilityFilter } from "./world";

type Viewer = { userId: string; role: Role };
type ArticleOption = { id: string; title: string; type: WorldArticleType; parentId: string | null; raceId: string | null };
type TagOption = { id: string; name: string };
type CharacterOption = { id: string; name: string; kind: EntityKind };
type ItemOption = { id: string; name: string; kind: ItemKind };
type RelationOption = { sourceId: string; targetId: string; kind: WorldRelationKind; id: string; title: string; type: WorldArticleType };

// A single SQL statement, without joining independent one-to-many lists into a
// Cartesian product. No cover URLs, images or article bodies in form options.
function jsonRows(query: SQL) {
  // Drizzle's postgres-js versions differ in JSON decoding for raw queries.
  // Explicit text output keeps the transport contract independent of driver parsers.
  return sql<string>`(select coalesce(jsonb_agg(to_jsonb(world_row)), '[]'::jsonb)::text from (${query}) as world_row)`;
}

function sortByName<T extends { name: string }>(rows: T[]): T[] {
  return rows.sort((a, b) => a.name.localeCompare(b.name, "ru"));
}
function sortByTitle<T extends { title: string }>(rows: T[]): T[] {
  return rows.sort((a, b) => a.title.localeCompare(b.title, "ru"));
}

// PostgreSQL errors may contain SQL parameters. Log only the safe classification
// and timing, never a secret article, a connection string or an image payload.
export async function worldRead<T>(operation: string, query: () => PromiseLike<T>): Promise<T> {
  const start = Date.now();
  console.info("[world] read start", { operation });
  try {
    const result = await query();
    const elapsedMs = Date.now() - start;
    if (elapsedMs > 2000) console.warn("[world] slow read", { operation, elapsedMs });
    return result;
  } catch (error) {
    const detail = error as { name?: string; code?: string; cause?: { code?: string } } | null;
    console.error("[world] read failed", { operation, elapsedMs: Date.now() - start, name: detail?.name, code: detail?.cause?.code ?? detail?.code });
    // Do not surface the SQL and its parameters through the route error boundary.
    throw new Error("World read failed");
  }
}

function articleOptionsSql(campaignId: string, viewer: Viewer) {
  return jsonRows(sql`select ${worldArticles.id}, ${worldArticles.title}, ${worldArticles.type},
    ${worldArticles.parentId} as "parentId", ${worldArticles.raceId} as "raceId"
    from ${worldArticles}
    where ${and(eq(worldArticles.campaignId, campaignId), worldVisibilityFilter(viewer))}`);
}
function tagsSql(campaignId: string) {
  return jsonRows(sql`select ${worldTags.id}, ${worldTags.name} from ${worldTags}
    where ${eq(worldTags.campaignId, campaignId)}`);
}
function characterVisibility(campaignId: string, viewer: Viewer) {
  // Match existing visibility rules for linked characters, including the DM.
  return and(eq(characters.campaignId, campaignId), or(eq(characters.isHidden, false), eq(characters.ownerId, viewer.userId)));
}

function catalogArticles(rows: ArticleOption[]) {
  const articles = visibleWorldHierarchy(sortByTitle(rows));
  return { articles, races: articles.filter((row) => row.type === "RACE").map(({ id, title }) => ({ id, title })) };
}

/** Index and create use one connection and one statement for their dictionaries. */
export async function loadWorldIndexOptions(campaignId: string, viewer: Viewer) {
  const [row] = await worldRead("index.options", () => getDb().execute<{ articles: string; tags: string }>(sql`
    select ${articleOptionsSql(campaignId, viewer)} as articles, ${tagsSql(campaignId)} as tags
  `));
  return { ...catalogArticles(decodeWorldRows<ArticleOption>(row.articles)), tags: sortByName(decodeWorldRows<TagOption>(row.tags)) };
}

export async function loadWorldFormOptions(campaignId: string, viewer: Viewer) {
  const [row] = await worldRead("form.options", () => getDb().execute<{
    articles: string; tags: string; characters: string; items: string;
  }>(sql`select ${articleOptionsSql(campaignId, viewer)} as articles, ${tagsSql(campaignId)} as tags,
    ${jsonRows(sql`select ${characters.id}, ${cardName} as name, ${characters.kind}
      from ${characters} where ${characterVisibility(campaignId, viewer)}`)} as characters,
    ${jsonRows(sql`select ${items.id}, ${items.name}, ${items.kind}
      from ${items} where ${eq(items.campaignId, campaignId)}`)} as items
  `));
  return { ...catalogArticles(decodeWorldRows<ArticleOption>(row.articles)), tags: sortByName(decodeWorldRows<TagOption>(row.tags)), characters: sortByName(decodeWorldRows<CharacterOption>(row.characters)), items: sortByName(decodeWorldRows<ItemOption>(row.items)) };
}

/** One statement for the reading/editing page's associated records. Both directions
 *  are filtered using the visible endpoint; no hidden relation IDs leave the server. */
export async function loadWorldArticleLinks(campaignId: string, viewer: Viewer, id: string, checkChildren: boolean) {
  const visibleEndpoint = sql`case when ${worldRelations.sourceId} = ${id} then ${worldRelations.targetId} else ${worldRelations.sourceId} end`;
  const [row] = await worldRead("article.links", () => getDb().execute<{
    relations: string; tags: string; characters: string; items: string; hasChildren: boolean;
  }>(sql`select
    ${jsonRows(sql`select ${worldRelations.sourceId} as "sourceId", ${worldRelations.targetId} as "targetId",
      ${worldRelations.kind}, ${worldArticles.id}, ${worldArticles.title}, ${worldArticles.type}
      from ${worldRelations} inner join ${worldArticles} on ${worldArticles.id} = ${visibleEndpoint}
      where ${and(or(eq(worldRelations.sourceId, id), eq(worldRelations.targetId, id)), eq(worldArticles.campaignId, campaignId), worldVisibilityFilter(viewer))}`)} as relations,
    ${jsonRows(sql`select ${worldTags.id}, ${worldTags.name} from ${worldArticleTags}
      inner join ${worldTags} on ${worldTags.id} = ${worldArticleTags.tagId}
      where ${and(eq(worldArticleTags.articleId, id), eq(worldTags.campaignId, campaignId))}`)} as tags,
    ${jsonRows(sql`select ${characters.id}, ${cardName} as name, ${characters.kind} from ${worldCharacterLinks}
      inner join ${characters} on ${characters.id} = ${worldCharacterLinks.characterId}
      where ${and(eq(worldCharacterLinks.articleId, id), characterVisibility(campaignId, viewer))}`)} as characters,
    ${jsonRows(sql`select ${items.id}, ${items.name}, ${items.kind} from ${worldItemLinks}
      inner join ${items} on ${items.id} = ${worldItemLinks.itemId}
      where ${and(eq(worldItemLinks.articleId, id), eq(items.campaignId, campaignId))}`)} as items,
    ${checkChildren ? sql`exists (select 1 from ${worldArticles} where ${eq(worldArticles.parentId, id)})` : sql`false`} as "hasChildren"
  `));
  return { hasChildren: row.hasChildren, relations: sortByTitle(decodeWorldRows<RelationOption>(row.relations)), tags: sortByName(decodeWorldRows<TagOption>(row.tags)), characters: sortByName(decodeWorldRows<CharacterOption>(row.characters)), items: sortByName(decodeWorldRows<ItemOption>(row.items)) };
}
