"use server";

import { databaseFailure } from "@/lib/safe-error";

import { linkDelta, changesHierarchy } from "@/lib/world-delta";
import { storeImage } from "@/lib/media-storage.mjs";

import { prepareExplicitReferences } from "@/lib/world-text";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq, inArray, ne, or, sql } from "drizzle-orm";
import { getDb } from "@/db";
import {
  characters,
  items,
  worldArticleTags,
  worldArticles,
  worldCharacterLinks,
  worldItemLinks,
  worldRelations,
  worldTags,
  type WorldArticle,
  type WorldArticleType,
  type WorldRelationKind,
} from "@/db/schema";
import { requireSession, type Session } from "@/lib/auth";
import {
  canChangeWorldVisibility,
  canCreateWorldVisibility,
  canDeleteWorldArticle,
  canEditWorldArticle,
  canReadWorldArticle,
  isWorldId,
  worldAncestorCheck,
  worldParentTypes,
  worldVisibilityFilter,
  WORLD_CHARACTER_LINK_TYPES,
  WORLD_DEITY_LINK_TYPES,
  WORLD_RACE_FIELD_TYPES,
  worldTypeRequiresParent,
  WORLD_ITEM_LINK_TYPES,
} from "@/lib/world";
import {
  parseWorldArticleInput,
  type WorldArticleInput,
} from "@/lib/world-input";

export type WorldActionState = { error?: string };

type Ok<T> = { ok: true; value: T };
type Fail = { ok: false; error: string };
type Result<T> = Ok<T> | Fail;
type WorldTx = Parameters<Parameters<ReturnType<typeof getDb>["transaction"]>[0]>[0];

// Structural changes exclude all other writers. Ordinary edits share this lock and lock only their own row.
async function lockWorld(tx: WorldTx, campaignId: string, structural = true) {
  if (!structural) {
    await tx.execute(sql`select pg_advisory_xact_lock_shared(hashtextextended(${campaignId}, 0))`);
    return;
  }
  await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${campaignId}, 0))`);
}

function readPayload(formData: FormData): unknown {
  const raw = formData.get("payload");

  if (typeof raw !== "string") {
    return null;
  }

  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

async function loadVisibleWorldArticle(db: WorldTx, session: Session, id: string) {
  if (!session.campaign) {
    return null;
  }

  const [row] = await db
    .select()
    .from(worldArticles)
    .where(
      and(
        eq(worldArticles.id, id),
        eq(worldArticles.campaignId, session.campaign.id),
        worldVisibilityFilter({ userId: session.user.id, role: session.role }),
      ),
    )
    .limit(1).for("no key update");

  return row ?? null;
}

async function titleTaken(
  db: WorldTx | ReturnType<typeof getDb>,
  campaignId: string,
  viewer: { userId: string; role: "PLAYER" | "DM" },
  title: string,
  excludeId?: string,
): Promise<boolean> {
  const [row] = await db
    .select({ id: worldArticles.id })
    .from(worldArticles)
    .where(
      and(
        eq(worldArticles.campaignId, campaignId),
        sql`lower(${worldArticles.title}) = lower(${title.trim()})`,
        worldVisibilityFilter(viewer),
        excludeId ? ne(worldArticles.id, excludeId) : undefined,
      ),
    )
    .limit(1);

  return Boolean(row);
}

async function validateParent(
  db: WorldTx,
  session: Session,
  type: WorldArticleType,
  parentId: string | null,
  currentId?: string,
): Promise<Result<string | null>> {
  if (!session.campaign) {
    return { ok: false, error: "Кампания не найдена." };
  }

  if (!worldTypeRequiresParent(type)) {
    return { ok: true, value: null };
  }

  if (!parentId) {
    return { ok: false, error: "Выберите родительскую статью." };
  }

  const [parent] = await db
    .select({ id: worldArticles.id, type: worldArticles.type,
      cycle: currentId ? worldAncestorCheck(session.campaign.id,currentId,parentId) : sql<boolean>`false` })
    .from(worldArticles)
    .where(
      and(
        eq(worldArticles.id, parentId),
        eq(worldArticles.campaignId, session.campaign.id),
        worldVisibilityFilter({ userId: session.user.id, role: session.role }),
      ),
    )
    .limit(1);

  if (!parent) {
    return { ok: false, error: "Родительская статья не найдена." };
  }

  if (!worldParentTypes(type).includes(parent.type)) {
    return { ok: false, error: "Для этого типа нельзя выбрать такую родительскую статью." };
  }

  if (currentId) {
    if (parent.id === currentId) {
      return { ok: false, error: "Статья не может быть родителем самой себе." };
    }

    if (parent.cycle) {
      return { ok: false, error: "Нельзя выбрать потомка в качестве родителя." };
    }
  }

  return { ok: true, value: parent.id };
}

async function validateRace(
  db: WorldTx,
  session: Session,
  type: WorldArticleType,
  parentId: string | null,
  raceId: string | null,
): Promise<Result<string | null>> {
  if (!session.campaign) {
    return { ok: false, error: "Кампания не найдена." };
  }

  if (type === "STATE" || type === "DEITY") {
    return { ok: true, value: parentId };
  }

  if (!WORLD_RACE_FIELD_TYPES.has(type) || !raceId) {
    return { ok: true, value: null };
  }

  const [race] = await db
    .select({ id: worldArticles.id })
    .from(worldArticles)
    .where(
      and(
        eq(worldArticles.id, raceId),
        eq(worldArticles.campaignId, session.campaign.id),
        eq(worldArticles.type, "RACE"),
        worldVisibilityFilter({ userId: session.user.id, role: session.role }),
      ),
    )
    .limit(1);

  if (!race) {
    return { ok: false, error: "Выбранная раса не найдена." };
  }

  return { ok: true, value: race.id };
}

async function validateArticleLinks(
  db: WorldTx,
  session: Session,
  ids: string[],
  allowedTypes: WorldArticleType[],
  currentId?: string,
): Promise<Result<string[]>> {
  if (!session.campaign || ids.length === 0) {
    return { ok: true, value: [] };
  }

  const unique = [...new Set(ids)].filter((id) => id !== currentId);

  if (unique.length === 0) {
    return { ok: true, value: [] };
  }

  const rows = await db
    .select({ id: worldArticles.id, type: worldArticles.type })
    .from(worldArticles)
    .where(
      and(
        eq(worldArticles.campaignId, session.campaign.id),
        inArray(worldArticles.id, unique),
        worldVisibilityFilter({ userId: session.user.id, role: session.role }),
      ),
    );

  if (rows.length !== unique.length) {
    return { ok: false, error: "Некоторые выбранные статьи недоступны." };
  }

  const byId = new Map(rows.map((row) => [row.id, row.type]));
  const value: string[] = [];

  for (const id of unique) {
    const targetType = byId.get(id);

    if (!targetType) {
      return { ok: false, error: "Некоторые выбранные статьи недоступны." };
    }

    if (!allowedTypes.includes(targetType)) {
      return { ok: false, error: "Среди выбранных статей есть неподходящая по типу." };
    }

    value.push(id);
  }

  return { ok: true, value };
}

async function validateTags(db: WorldTx, session: Session, ids: string[]): Promise<Result<string[]>> {
  if (!session.campaign || ids.length === 0) {
    return { ok: true, value: [] };
  }

  const unique = [...new Set(ids)];
  const rows = await db
    .select({ id: worldTags.id })
    .from(worldTags)
    .where(and(eq(worldTags.campaignId, session.campaign.id), inArray(worldTags.id, unique)));

  if (rows.length !== unique.length) {
    return { ok: false, error: "Некоторые теги не найдены." };
  }

  return { ok: true, value: unique };
}

async function validateCharacters(db: WorldTx, session: Session, ids: string[]): Promise<Result<string[]>> {
  if (!session.campaign || ids.length === 0) {
    return { ok: true, value: [] };
  }

  const unique = [...new Set(ids)];
  const rows = await db
    .select({ id: characters.id })
    .from(characters)
    .where(
      and(
        eq(characters.campaignId, session.campaign.id),
        inArray(characters.id, unique),
        sql`(${characters.isHidden} = false or ${characters.ownerId} = ${session.user.id})`,
      ),
    );

  if (rows.length !== unique.length) {
    return { ok: false, error: "Некоторые персонажи недоступны." };
  }

  return { ok: true, value: unique };
}

async function validateItems(db: WorldTx, session: Session, ids: string[]): Promise<Result<string[]>> {
  if (!session.campaign || ids.length === 0) {
    return { ok: true, value: [] };
  }

  const unique = [...new Set(ids)];
  const rows = await db
    .select({ id: items.id })
    .from(items)
    .where(and(eq(items.campaignId, session.campaign.id), inArray(items.id, unique)));

  if (rows.length !== unique.length) {
    return { ok: false, error: "Некоторые предметы не найдены." };
  }

  return { ok: true, value: unique };
}

type PreparedWorldArticle = {
  type: WorldArticleType;
  title: string;
  summary: string;
  body: string;
  visibility: WorldArticleInput["visibility"];
  parentId: string | null;
  raceId: string | null;
  images: string[];
  coverUrl: string;
  tagIds: string[];
  deityIds: string[];
  habitatIds: string[];
  relatedIds: string[];
  characterIds: string[];
  itemIds: string[];
};

async function prepareWorldArticle(
  db: WorldTx,
  session: Session,
  value: WorldArticleInput,
  existing?: WorldArticle,
): Promise<Result<PreparedWorldArticle>> {
  const currentId = existing?.id;
  const viewer = { userId: session.user.id, role: session.role };
  async function hiddenExistingReference(id: string | null | undefined) {
    if (!id || !session.campaign) return null;
    const [row] = await db.select({ id: worldArticles.id, type: worldArticles.type, createdBy: worldArticles.createdBy, visibility: worldArticles.visibility })
      .from(worldArticles).where(and(eq(worldArticles.id, id), eq(worldArticles.campaignId, session.campaign.id))).limit(1);
    return row && !canReadWorldArticle(viewer, row) ? row : null;
  }
  const unchangedType = existing?.type === value.type;
  const hiddenParent = unchangedType && !value.parentId ? await hiddenExistingReference(existing?.parentId) : null;
  const parent: Result<string | null> = hiddenParent && worldParentTypes(value.type).includes(hiddenParent.type)
    ? { ok: true, value: hiddenParent.id }
    : await validateParent(db, session, value.type, value.parentId, currentId);

  if (!parent.ok) {
    return parent;
  }

  const hiddenRace = unchangedType && !value.raceId && WORLD_RACE_FIELD_TYPES.has(value.type)
    ? await hiddenExistingReference(existing?.raceId) : null;
  const race: Result<string | null> = hiddenRace?.type === "RACE"
    ? { ok: true, value: hiddenRace.id }
    : await validateRace(db, session, value.type, parent.value, value.raceId);

  if (!race.ok) {
    return race;
  }

  const emptyLinks: Result<string[]> = { ok: true, value: [] };

  const deityIds = WORLD_DEITY_LINK_TYPES.has(value.type)
    ? await validateArticleLinks(db, session, value.deityIds, ["DEITY"], currentId)
    : emptyLinks;

  if (!deityIds.ok) {
    return deityIds;
  }

  const habitatIds =
    value.type === "BESTIARY"
      ? await validateArticleLinks(
          db,
          session,
          value.habitatIds,
          ["RACE", "LOCATION"],
          currentId,
        )
      : emptyLinks;

  if (!habitatIds.ok) {
    return habitatIds;
  }

  const relatedIds = await validateArticleLinks(
    db,
    session,
    value.relatedIds,
    [
      "RACE",
      "STATE",
      "LOCATION",
      "DEITY",
      "HISTORY",
      "CHARACTER",
      "BESTIARY",
    ],
    currentId,
  );

  if (!relatedIds.ok) {
    return relatedIds;
  }

  const characterIds = WORLD_CHARACTER_LINK_TYPES.has(value.type)
    ? await validateCharacters(db, session, value.characterIds)
    : emptyLinks;

  if (!characterIds.ok) {
    return characterIds;
  }

  const itemIds = WORLD_ITEM_LINK_TYPES.has(value.type)
    ? await validateItems(db, session, value.itemIds)
    : emptyLinks;

  if (!itemIds.ok) {
    return itemIds;
  }

  const tagIds = await validateTags(db, session, value.tagIds);

  if (!tagIds.ok) {
    return tagIds;
  }

  return {
    ok: true,
    value: {
      type: value.type,
      title: value.title,
      summary: value.summary,
      body: value.body,
      visibility: value.visibility,
      parentId: parent.value,
      raceId: race.value,
      images: value.images,
      coverUrl: value.images[0] ?? "",
      tagIds: tagIds.value,
      deityIds: deityIds.value,
      habitatIds: habitatIds.value,
      relatedIds: relatedIds.value,
      characterIds: characterIds.value,
      itemIds: itemIds.value,
    },
  };
}

function relationValues(
  sourceId: string,
  kind: WorldRelationKind,
  ids: string[],
): { sourceId: string; targetId: string; kind: WorldRelationKind }[] {
  return [...new Set(ids)].map((targetId) => ({ sourceId, targetId, kind }));
}

async function saveLinks(
  tx: WorldTx,
  articleId: string,
  prepared: PreparedWorldArticle,
): Promise<void> {
  const relations = [
    ...relationValues(articleId, "DEITY", prepared.deityIds),
    ...relationValues(articleId, "HABITAT", prepared.habitatIds),
    ...relationValues(articleId, "RELATED", prepared.relatedIds),
  ];

  if (relations.length > 0) {
    await tx.insert(worldRelations).values(relations);
  }

  if (prepared.tagIds.length > 0) {
    await tx
      .insert(worldArticleTags)
      .values(prepared.tagIds.map((tagId) => ({ articleId, tagId })));
  }

  if (prepared.characterIds.length > 0) {
    await tx
      .insert(worldCharacterLinks)
      .values([...new Set(prepared.characterIds)].map((characterId) => ({ articleId, characterId })));
  }

  if (prepared.itemIds.length > 0) {
    await tx
      .insert(worldItemLinks)
      .values(prepared.itemIds.map((itemId) => ({ articleId, itemId })));
  }
}

// Single snapshot for all four relationship sets. Never serialize hidden targets to a client.
async function updateLinks(tx: WorldTx, session: Session, article: WorldArticle, next: PreparedWorldArticle) {
  const id = article.id;
  const viewer = {userId:session.user.id,role:session.role};
  const rows = await tx.execute<{kind:string; target:string; hidden:boolean}>(sql`
    select r.kind, r.target_id as target, not (${worldVisibilityFilter(viewer) ?? sql`true`}) as hidden
      from world_relations r join ${worldArticles} on ${worldArticles.id} = r.target_id
      where r.source_id = ${id} and ${worldArticles.campaignId} = ${article.campaignId}
    union all
    select 'character', l.character_id, c.is_hidden and c.owner_id <> ${session.user.id}
      from world_character_links l join characters c on c.id = l.character_id
      where l.article_id = ${id} and c.campaign_id = ${article.campaignId}
    union all select 'tag', tag_id, false from world_article_tags where article_id = ${id}
    union all select 'item', item_id, false from world_item_links where article_id = ${id}
  `);
  const previous = (kind:string) => rows.filter(row => row.kind === kind).map(row => row.target);
  for (const {kind,target,hidden} of rows) {
    if (!hidden) continue;
    if (kind === "DEITY" && WORLD_DEITY_LINK_TYPES.has(next.type)) next.deityIds.push(target);
    else if (kind === "HABITAT" && next.type === "BESTIARY") next.habitatIds.push(target);
    else if (kind === "RELATED") next.relatedIds.push(target);
    else if (kind === "character" && WORLD_CHARACTER_LINK_TYPES.has(next.type)) next.characterIds.push(target);
    else return {ok:false as const,error:"Сначала проверьте связи статьи с другими материалами."};
  }

  const tags = linkDelta(previous("tag"),next.tagIds);
  const heroes = linkDelta(previous("character"),next.characterIds);
  const items = linkDelta(previous("item"),next.itemIds);
  const deity = linkDelta(previous("DEITY"),next.deityIds);
  const habitat = linkDelta(previous("HABITAT"),next.habitatIds);
  const related = linkDelta(previous("RELATED"),next.relatedIds);
  const removeKind = (kind:WorldRelationKind,ids:string[]) => ids.length
    ? and(eq(worldRelations.kind,kind),inArray(worldRelations.targetId,ids)) : undefined;
  const removeRelations = or(removeKind("DEITY",deity.remove),removeKind("HABITAT",habitat.remove),
    removeKind("RELATED",related.remove));
  if (removeRelations) await tx.delete(worldRelations).where(and(eq(worldRelations.sourceId,id),removeRelations));
  if (tags.remove.length) await tx.delete(worldArticleTags).where(and(eq(worldArticleTags.articleId,id),inArray(worldArticleTags.tagId,tags.remove)));
  if (heroes.remove.length) await tx.delete(worldCharacterLinks).where(and(eq(worldCharacterLinks.articleId,id),inArray(worldCharacterLinks.characterId,heroes.remove)));
  if (items.remove.length) await tx.delete(worldItemLinks).where(and(eq(worldItemLinks.articleId,id),inArray(worldItemLinks.itemId,items.remove)));
  await saveLinks(tx,id,{...next,tagIds:tags.add,characterIds:heroes.add,itemIds:items.add,
    deityIds:deity.add,habitatIds:habitat.add,relatedIds:related.add});
  return null;
}

/** A type change must not leave children, race references or typed incoming links invalid. */
async function validateIncomingType(tx: WorldTx, existing: WorldArticle, nextType: WorldArticleType): Promise<Fail | null> {
  if (nextType === existing.type) return null;
  const children = await tx.select({ type: worldArticles.type }).from(worldArticles)
    .where(and(eq(worldArticles.campaignId, existing.campaignId), eq(worldArticles.parentId, existing.id)));
  const [raceReference] = await tx.select({ id: worldArticles.id }).from(worldArticles)
    .where(and(eq(worldArticles.campaignId, existing.campaignId), eq(worldArticles.raceId, existing.id))).limit(1);
  const incoming = await tx.select({ kind: worldRelations.kind }).from(worldRelations)
    .innerJoin(worldArticles, eq(worldArticles.id, worldRelations.sourceId))
    .where(and(eq(worldArticles.campaignId, existing.campaignId), eq(worldRelations.targetId, existing.id)));
  if (children.some((child) => !worldParentTypes(child.type).includes(nextType)) ||
    (raceReference && nextType !== "RACE") || incoming.some((link) =>
      (link.kind === "DEITY" && nextType !== "DEITY") || (link.kind === "HABITAT" && nextType !== "RACE" && nextType !== "LOCATION"))) {
    return { ok: false, error: "Нельзя изменить тип статьи: сначала проверьте её связи и дочерние материалы." };
  }
  return null;
}

function articleFields(prepared: PreparedWorldArticle) {
  const { type, title, summary, body, visibility, parentId, raceId, images, coverUrl } = prepared;
  return { type, title, summary, body, visibility, parentId, raceId, images, coverUrl };
}

export async function createWorldArticleAction(_prev: WorldActionState, formData: FormData): Promise<WorldActionState> {
  try {
    const session = await requireSession();
    if (!session.campaign) return { error: "Кампания не найдена." };
    const campaignId = session.campaign.id;
    const viewer = { userId: session.user.id, role: session.role };
    const raw = readPayload(formData);
    const parsed = parseWorldArticleInput(raw);
    if (!parsed.ok) return { error: parsed.error };
    if (!canCreateWorldVisibility(viewer, parsed.value.visibility)) return { error: "Секретную статью может создать только мастер." };
    if (parsed.value.images.length && await titleTaken(getDb(),campaignId,viewer,parsed.value.title))
      return {error:"Статья с таким названием уже есть."};
    try {parsed.value.images=await Promise.all(parsed.value.images.map(image=>storeImage(image,campaignId)));} catch {return {error:"Не удалось сохранить изображения. Повторите попытку."};}
    const result = await getDb().transaction(async (tx): Promise<Result<string>> => {
      await lockWorld(tx, campaignId);
      if (await titleTaken(tx, campaignId, viewer, parsed.value.title)) return { ok: false, error: "Статья с таким названием уже есть." };
      const prepared = await prepareWorldArticle(tx, session, parsed.value);
      if (!prepared.ok) return prepared;
      const refs=prepareExplicitReferences(parsed.value.body,(raw as {inlineLinks?:unknown})?.inlineLinks,{});
      if(!refs)return {ok:false,error:"Некорректные внутренние ссылки (максимум 60)."};
      const valid=await validateArticleLinks(tx,session,refs.newTargets,["RACE","STATE","LOCATION","DEITY","HISTORY","CHARACTER","BESTIARY"]);
      if(!valid.ok)return valid;
      const [created] = await tx.insert(worldArticles).values({ campaignId, createdBy: session.user.id, ...articleFields(prepared.value),inlineLinks:refs.links })
        .returning({ id: worldArticles.id });
      await saveLinks(tx, created.id, prepared.value);
      return { ok: true, value: created.id };
    });
    if (!result.ok) return { error: result.error };
    revalidatePath("/");
    revalidatePath("/world");
    revalidatePath("/world/[id]", "page");
    revalidatePath("/world/[id]/edit", "page");
    redirect(`/world/${result.value}`);
  } catch (error) {
    return databaseFailure("createWorldArticleAction", error);
  }
}

export async function updateWorldArticleAction(_prev: WorldActionState, formData: FormData): Promise<WorldActionState> {
  try {
    const session = await requireSession();
    const id = formData.get("id");
    if (!session.campaign || !isWorldId(id)) return { error: "Статья не найдена." };
    const campaignId = session.campaign.id;
    const viewer = { userId: session.user.id, role: session.role };
    const raw = readPayload(formData);
    // Check access and revision before any storage write. Repeat these checks in
    // the transaction after the upload, so a concurrent edit cannot be overwritten.
    const [preflight]=await getDb().select({id:worldArticles.id,createdBy:worldArticles.createdBy,visibility:worldArticles.visibility,
      type:worldArticles.type,title:worldArticles.title,parentId:worldArticles.parentId,raceId:worldArticles.raceId,
      updatedAt:worldArticles.updatedAt})
      .from(worldArticles).where(and(eq(worldArticles.id,id),eq(worldArticles.campaignId,campaignId),worldVisibilityFilter(viewer))).limit(1);
    if(!preflight||!canEditWorldArticle(viewer,preflight)) return {error:"Статья не найдена."};
    if(formData.get("revision")!==preflight.updatedAt.toISOString()) return {error:"Статья изменилась после открытия формы. Скопируйте свои правки и обновите страницу."};
    const preliminary=parseWorldArticleInput(raw,true,Array(6).fill(""));
    if(!preliminary.ok) return {error:preliminary.error};
    if(preliminary.value.visibility!==preflight.visibility&&(!canChangeWorldVisibility(viewer,preflight)||!canCreateWorldVisibility(viewer,preliminary.value.visibility))) return {error:"Недоступное изменение видимости."};
    const newImages=[...new Set(preliminary.value.images.filter(Boolean))];
    if(newImages.length && await titleTaken(getDb(),campaignId,viewer,preliminary.value.title,id))
      return {error:"Статья с таким названием уже есть."};
    const structural = changesHierarchy(preflight, preliminary.value);
    const uploaded=new Map<string,string>();
    try {await Promise.all(newImages.map(async image=>uploaded.set(image,await storeImage(image,campaignId))));}
    catch {return {error:"Не удалось сохранить изображения. Повторите попытку."};}
    const result = await getDb().transaction(async (tx): Promise<Result<string>> => {
      await lockWorld(tx, campaignId, structural);
      const existing = await loadVisibleWorldArticle(tx, session, id);
      if (!existing || !canEditWorldArticle(viewer, existing)) return { ok: false, error: "Статья не найдена." };
      if (formData.get("revision") !== existing.updatedAt.toISOString() || changesHierarchy(existing, preflight)) {
        return { ok: false, error: "Статья изменилась после открытия формы. Скопируйте свои правки и обновите страницу." };
      }
      const parsed = parseWorldArticleInput(raw, true, Array.isArray(existing.images) ? existing.images : []);
      if (!parsed.ok) return parsed;
      parsed.value.images=parsed.value.images.map(image=>uploaded.get(image)??image);
      if (parsed.value.visibility !== existing.visibility) {
        if (!canChangeWorldVisibility(viewer, existing)) return { ok: false, error: "Менять видимость может только автор статьи или мастер." };
        if (!canCreateWorldVisibility(viewer, parsed.value.visibility)) return { ok: false, error: "Секретной статью может сделать только мастер." };
      }
      if (structural && await titleTaken(tx, campaignId, viewer, parsed.value.title, id)) return { ok: false, error: "Статья с таким названием уже есть." };
      const incomingError = await validateIncomingType(tx, existing, parsed.value.type);
      if (incomingError) return incomingError;
      const prepared = await prepareWorldArticle(tx, session, parsed.value, existing);
      if (!prepared.ok) return prepared;
      const refs=prepareExplicitReferences(parsed.value.body,(raw as {inlineLinks?:unknown})?.inlineLinks,existing.inlineLinks);
      if(!refs||refs.newTargets.includes(id))return {ok:false,error:"Некорректные внутренние ссылки (максимум 60, без ссылки на эту статью)."};
      const valid=await validateArticleLinks(tx,session,refs.newTargets,["RACE","STATE","LOCATION","DEITY","HISTORY","CHARACTER","BESTIARY"],id);
      if(!valid.ok)return valid;
      const problem = await updateLinks(tx,session,existing,prepared.value);
      if (problem) return problem;
      // The row is locked and checked above. Keep the token monotonic even for two writes in one millisecond.
      await tx.update(worldArticles).set({ ...articleFields(prepared.value),inlineLinks:refs.links,
        updatedAt: sql`greatest(clock_timestamp(), ${worldArticles.updatedAt} + interval '1 millisecond')` })
        .where(and(eq(worldArticles.id, id), eq(worldArticles.campaignId, campaignId)));
      return { ok: true, value: id };
    });
    if (!result.ok) return { error: result.error };
    revalidatePath("/");
    revalidatePath("/world");
    revalidatePath("/world/[id]", "page");
    revalidatePath("/world/[id]/edit", "page");
    redirect(`/world/${id}`);
  } catch (error) {
    return databaseFailure("updateWorldArticleAction", error);
  }
}

export async function deleteWorldArticleAction(formData: FormData): Promise<void> {
  try {
    const session = await requireSession();
    const id = formData.get("id");
    if (!session.campaign || !isWorldId(id)) redirect("/world");
    const campaignId = session.campaign.id;
    const result = await getDb().transaction(async (tx) => {
      await lockWorld(tx, campaignId);
      const existing = await loadVisibleWorldArticle(tx, session, id);
      if (!existing) return "missing";
      if (!canDeleteWorldArticle({ userId: session.user.id, role: session.role }, existing)) return "forbidden";
      const [child] = await tx.select({ id: worldArticles.id }).from(worldArticles)
        .where(and(eq(worldArticles.parentId, id), eq(worldArticles.campaignId, campaignId))).limit(1);
      if (child) return "children";
      await tx.delete(worldArticles).where(and(eq(worldArticles.id, id), eq(worldArticles.campaignId, campaignId)));
      return "deleted";
    });
    if (result === "children") redirect(`/world/${id}?error=children`);
    if (result === "forbidden") redirect(`/world/${id}`);
    revalidatePath("/");
    revalidatePath("/world");
    revalidatePath("/world/[id]", "page");
    revalidatePath("/world/[id]/edit", "page");
    redirect("/world");
  } catch (error) {
    throw new Error(databaseFailure("deleteWorldArticleAction", error).error);
  }
}
