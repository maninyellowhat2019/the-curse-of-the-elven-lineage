"use server";

import { storeImage } from "@/lib/media-storage.mjs";

import { prepareExplicitReferences } from "@/lib/world-text";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq, inArray, ne, sql } from "drizzle-orm";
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
  worldAncestorIds,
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

// Serialize world writes within a campaign, so title and hierarchy checks cannot race.
async function lockWorld(tx: WorldTx, campaignId: string) {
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
    .limit(1);

  return row ?? null;
}

async function titleTaken(
  db: WorldTx,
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
    .select({ id: worldArticles.id, type: worldArticles.type })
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

    const rows = await db.select({ id: worldArticles.id, parentId: worldArticles.parentId })
      .from(worldArticles).where(eq(worldArticles.campaignId, session.campaign.id));
    const cycle = worldAncestorIds(rows, parent.id).has(currentId);

    if (cycle) {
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

/** Preserve relationships the editor cannot see. Never send their IDs to the browser. */
async function preserveHiddenLinks(tx: WorldTx, session: Session, existing: WorldArticle, prepared: PreparedWorldArticle): Promise<Fail | null> {
  const viewer = { userId: session.user.id, role: session.role };
  const campaignId = session.campaign!.id;
  const relations = await tx.select({ targetId: worldRelations.targetId, kind: worldRelations.kind,
    visibility: worldArticles.visibility, createdBy: worldArticles.createdBy })
    .from(worldRelations).innerJoin(worldArticles, eq(worldArticles.id, worldRelations.targetId))
    .where(and(eq(worldRelations.sourceId, existing.id), eq(worldArticles.campaignId, campaignId)));
  for (const relation of relations) {
    if (canReadWorldArticle(viewer, relation)) continue;
    if (relation.kind === "DEITY" && WORLD_DEITY_LINK_TYPES.has(prepared.type)) prepared.deityIds.push(relation.targetId);
    else if (relation.kind === "HABITAT" && prepared.type === "BESTIARY") prepared.habitatIds.push(relation.targetId);
    else if (relation.kind === "RELATED") prepared.relatedIds.push(relation.targetId);
    else return { ok: false, error: "Нельзя изменить тип статьи: сначала проверьте её связи с другими материалами." };
  }
  const hiddenCharacters = await tx.select({ id: characters.id }).from(worldCharacterLinks)
    .innerJoin(characters, eq(characters.id, worldCharacterLinks.characterId))
    .where(and(eq(worldCharacterLinks.articleId, existing.id), eq(characters.campaignId, campaignId),
      eq(characters.isHidden, true), ne(characters.ownerId, session.user.id)));
  if (hiddenCharacters.length && !WORLD_CHARACTER_LINK_TYPES.has(prepared.type)) {
    return { ok: false, error: "Нельзя изменить тип статьи: сначала проверьте её связи с другими материалами." };
  }
  prepared.characterIds.push(...hiddenCharacters.map((row) => row.id));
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
  const session = await requireSession();
  if (!session.campaign) return { error: "Кампания не найдена." };
  const campaignId = session.campaign.id;
  const viewer = { userId: session.user.id, role: session.role };
  const raw = readPayload(formData);
  const parsed = parseWorldArticleInput(raw);
  if (!parsed.ok) return { error: parsed.error };
  if (!canCreateWorldVisibility(viewer, parsed.value.visibility)) return { error: "Секретную статью может создать только мастер." };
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
}

export async function updateWorldArticleAction(_prev: WorldActionState, formData: FormData): Promise<WorldActionState> {
  const session = await requireSession();
  const id = formData.get("id");
  if (!session.campaign || !isWorldId(id)) return { error: "Статья не найдена." };
  const campaignId = session.campaign.id;
  const viewer = { userId: session.user.id, role: session.role };
  const raw = readPayload(formData);
  // Check access and revision before any storage write. Repeat these checks in
  // the transaction after the upload, so a concurrent edit cannot be overwritten.
  const [preflight]=await getDb().select({id:worldArticles.id,createdBy:worldArticles.createdBy,visibility:worldArticles.visibility,updatedAt:worldArticles.updatedAt})
    .from(worldArticles).where(and(eq(worldArticles.id,id),eq(worldArticles.campaignId,campaignId),worldVisibilityFilter(viewer))).limit(1);
  if(!preflight||!canEditWorldArticle(viewer,preflight)) return {error:"Статья не найдена."};
  if(formData.get("revision")!==preflight.updatedAt.toISOString()) return {error:"Статья изменилась после открытия формы. Скопируйте свои правки и обновите страницу."};
  const preliminary=parseWorldArticleInput(raw,true,Array(6).fill(""));
  if(!preliminary.ok) return {error:preliminary.error};
  if(preliminary.value.visibility!==preflight.visibility&&(!canChangeWorldVisibility(viewer,preflight)||!canCreateWorldVisibility(viewer,preliminary.value.visibility))) return {error:"Недоступное изменение видимости."};
  const newImages=[...new Set(preliminary.value.images.filter(Boolean))];
  const uploaded=new Map<string,string>();
  try {await Promise.all(newImages.map(async image=>uploaded.set(image,await storeImage(image,campaignId))));}
  catch {return {error:"Не удалось сохранить изображения. Повторите попытку."};}
  const result = await getDb().transaction(async (tx): Promise<Result<string>> => {
    await lockWorld(tx, campaignId);
    const existing = await loadVisibleWorldArticle(tx, session, id);
    if (!existing || !canEditWorldArticle(viewer, existing)) return { ok: false, error: "Статья не найдена." };
    if (formData.get("revision") !== existing.updatedAt.toISOString()) {
      return { ok: false, error: "Статья изменилась после открытия формы. Скопируйте свои правки и обновите страницу." };
    }
    const parsed = parseWorldArticleInput(raw, true, Array.isArray(existing.images) ? existing.images : []);
    if (!parsed.ok) return parsed;
    parsed.value.images=parsed.value.images.map(image=>uploaded.get(image)??image);
    if (parsed.value.visibility !== existing.visibility) {
      if (!canChangeWorldVisibility(viewer, existing)) return { ok: false, error: "Менять видимость может только автор статьи или мастер." };
      if (!canCreateWorldVisibility(viewer, parsed.value.visibility)) return { ok: false, error: "Секретной статью может сделать только мастер." };
    }
    if (await titleTaken(tx, campaignId, viewer, parsed.value.title, id)) return { ok: false, error: "Статья с таким названием уже есть." };
    const incomingError = await validateIncomingType(tx, existing, parsed.value.type);
    if (incomingError) return incomingError;
    const prepared = await prepareWorldArticle(tx, session, parsed.value, existing);
    if (!prepared.ok) return prepared;
    const hiddenError = await preserveHiddenLinks(tx, session, existing, prepared.value);
    if (hiddenError) return hiddenError;
    const refs=prepareExplicitReferences(parsed.value.body,(raw as {inlineLinks?:unknown})?.inlineLinks,existing.inlineLinks);
    if(!refs||refs.newTargets.includes(id))return {ok:false,error:"Некорректные внутренние ссылки (максимум 60, без ссылки на эту статью)."};
    const valid=await validateArticleLinks(tx,session,refs.newTargets,["RACE","STATE","LOCATION","DEITY","HISTORY","CHARACTER","BESTIARY"],id);
    if(!valid.ok)return valid;
    await tx.update(worldArticles).set({ ...articleFields(prepared.value),inlineLinks:refs.links, updatedAt: new Date() })
      .where(and(eq(worldArticles.id, id), eq(worldArticles.campaignId, campaignId)));
    await tx.delete(worldRelations).where(eq(worldRelations.sourceId, id));
    await tx.delete(worldArticleTags).where(eq(worldArticleTags.articleId, id));
    await tx.delete(worldCharacterLinks).where(eq(worldCharacterLinks.articleId, id));
    await tx.delete(worldItemLinks).where(eq(worldItemLinks.articleId, id));
    await saveLinks(tx, id, prepared.value);
    return { ok: true, value: id };
  });
  if (!result.ok) return { error: result.error };
  revalidatePath("/");
  revalidatePath("/world");
  revalidatePath("/world/[id]", "page");
  revalidatePath("/world/[id]/edit", "page");
  redirect(`/world/${id}`);
}

export async function deleteWorldArticleAction(formData: FormData): Promise<void> {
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
}
