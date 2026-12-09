"use server";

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
  type WorldArticleType,
  type WorldRelationKind,
} from "@/db/schema";
import { requireSession, type Session } from "@/lib/auth";
import {
  canChangeWorldVisibility,
  canCreateWorldVisibility,
  canDeleteWorldArticle,
  canEditWorldArticle,
  countWorldChildren,
  isWorldDescendant,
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
  worldTitleKey,
  type WorldArticleInput,
} from "@/lib/world-input";

export type WorldActionState = { error?: string };

type Ok<T> = { ok: true; value: T };
type Fail = { ok: false; error: string };
type Result<T> = Ok<T> | Fail;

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

function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: string }).code === "23505"
  );
}

async function loadVisibleWorldArticle(session: Session, id: string) {
  if (!session.campaign) {
    return null;
  }

  const [row] = await getDb()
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
  campaignId: string,
  viewer: { userId: string; role: "PLAYER" | "DM" },
  title: string,
  excludeId?: string,
): Promise<boolean> {
  const [row] = await getDb()
    .select({ id: worldArticles.id })
    .from(worldArticles)
    .where(
      and(
        eq(worldArticles.campaignId, campaignId),
        sql`lower(${worldArticles.title}) = ${worldTitleKey(title)}`,
        worldVisibilityFilter(viewer),
        excludeId ? ne(worldArticles.id, excludeId) : undefined,
      ),
    )
    .limit(1);

  return Boolean(row);
}

async function validateParent(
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

  const [parent] = await getDb()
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

    const cycle = await isWorldDescendant(
      session.campaign.id,
      { userId: session.user.id, role: session.role },
      currentId,
      parent.id,
    );

    if (cycle) {
      return { ok: false, error: "Нельзя выбрать потомка в качестве родителя." };
    }
  }

  return { ok: true, value: parent.id };
}

async function validateRace(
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

  const [race] = await getDb()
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

  const rows = await getDb()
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

async function validateTags(session: Session, ids: string[]): Promise<Result<string[]>> {
  if (!session.campaign || ids.length === 0) {
    return { ok: true, value: [] };
  }

  const unique = [...new Set(ids)];
  const rows = await getDb()
    .select({ id: worldTags.id })
    .from(worldTags)
    .where(and(eq(worldTags.campaignId, session.campaign.id), inArray(worldTags.id, unique)));

  if (rows.length !== unique.length) {
    return { ok: false, error: "Некоторые теги не найдены." };
  }

  return { ok: true, value: unique };
}

async function validateCharacters(session: Session, ids: string[]): Promise<Result<string[]>> {
  if (!session.campaign || ids.length === 0) {
    return { ok: true, value: [] };
  }

  const unique = [...new Set(ids)];
  const rows = await getDb()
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

async function validateItems(session: Session, ids: string[]): Promise<Result<string[]>> {
  if (!session.campaign || ids.length === 0) {
    return { ok: true, value: [] };
  }

  const unique = [...new Set(ids)];
  const rows = await getDb()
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
  session: Session,
  value: WorldArticleInput,
  currentId?: string,
): Promise<Result<PreparedWorldArticle>> {
  const parent = await validateParent(session, value.type, value.parentId, currentId);

  if (!parent.ok) {
    return parent;
  }

  const race = await validateRace(session, value.type, parent.value, value.raceId);

  if (!race.ok) {
    return race;
  }

  const emptyLinks: Result<string[]> = { ok: true, value: [] };

  const deityIds = WORLD_DEITY_LINK_TYPES.has(value.type)
    ? await validateArticleLinks(session, value.deityIds, ["DEITY"], currentId)
    : emptyLinks;

  if (!deityIds.ok) {
    return deityIds;
  }

  const habitatIds =
    value.type === "BESTIARY"
      ? await validateArticleLinks(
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
    session,
    value.relatedIds,
    [
      "RACE",
      "STATE",
      "SETTLEMENT",
      "LOCATION",
      "DEITY",
      "HISTORY",
      "LEGEND",
      "CHARACTER",
      "BESTIARY",
    ],
    currentId,
  );

  if (!relatedIds.ok) {
    return relatedIds;
  }

  const characterIds = WORLD_CHARACTER_LINK_TYPES.has(value.type)
    ? await validateCharacters(session, value.characterIds)
    : emptyLinks;

  if (!characterIds.ok) {
    return characterIds;
  }

  const itemIds = WORLD_ITEM_LINK_TYPES.has(value.type)
    ? await validateItems(session, value.itemIds)
    : emptyLinks;

  if (!itemIds.ok) {
    return itemIds;
  }

  const tagIds = await validateTags(session, value.tagIds);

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
  return ids.map((targetId) => ({ sourceId, targetId, kind }));
}

async function saveLinks(
  tx: Parameters<Parameters<ReturnType<typeof getDb>["transaction"]>[0]>[0],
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
      .values(prepared.characterIds.map((characterId) => ({ articleId, characterId })));
  }

  if (prepared.itemIds.length > 0) {
    await tx
      .insert(worldItemLinks)
      .values(prepared.itemIds.map((itemId) => ({ articleId, itemId })));
  }
}

export async function createWorldArticleAction(
  _prev: WorldActionState,
  formData: FormData,
): Promise<WorldActionState> {
  const session = await requireSession();

  if (!session.campaign) {
    return { error: "Кампания не найдена." };
  }

  const parsed = parseWorldArticleInput(readPayload(formData));

  if (!parsed.ok) {
    return { error: parsed.error };
  }

  if (!canCreateWorldVisibility({ userId: session.user.id, role: session.role }, parsed.value.visibility)) {
    return { error: "Секретную статью может создать только мастер." };
  }

  if (
    await titleTaken(
      session.campaign.id,
      { userId: session.user.id, role: session.role },
      parsed.value.title,
    )
  ) {
    return { error: "Статья с таким названием уже есть." };
  }

  const prepared = await prepareWorldArticle(session, parsed.value);

  if (!prepared.ok) {
    return { error: prepared.error };
  }

  let createdId: string;

  try {
    createdId = await getDb().transaction(async (tx) => {
      const [created] = await tx
        .insert(worldArticles)
        .values({
          campaignId: session.campaign!.id,
          createdBy: session.user.id,
          type: prepared.value.type,
          title: prepared.value.title,
          summary: prepared.value.summary,
          body: prepared.value.body,
          visibility: prepared.value.visibility,
          parentId: prepared.value.parentId,
          raceId: prepared.value.raceId,
          images: prepared.value.images,
          coverUrl: prepared.value.coverUrl,
        })
        .returning({ id: worldArticles.id });

      await saveLinks(tx, created.id, prepared.value);

      return created.id;
    });
  } catch (error) {
    if (isUniqueViolation(error)) {
      return { error: "Статья с таким названием уже есть." };
    }

    throw error;
  }

  revalidatePath("/world");
  redirect(`/world/${createdId}`);
}

export async function updateWorldArticleAction(
  _prev: WorldActionState,
  formData: FormData,
): Promise<WorldActionState> {
  const session = await requireSession();
  const id = String(formData.get("id") ?? "");
  const parsed = parseWorldArticleInput(readPayload(formData));

  if (!parsed.ok) {
    return { error: parsed.error };
  }

  const existing = await loadVisibleWorldArticle(session, id);

  if (!existing) {
    return { error: "Статья не найдена." };
  }

  const viewer = { userId: session.user.id, role: session.role };

  if (!canEditWorldArticle(viewer, existing)) {
    return { error: "Нет прав на редактирование этой статьи." };
  }

  if (parsed.value.visibility !== existing.visibility) {
    if (!canChangeWorldVisibility(viewer, existing)) {
      return { error: "Менять видимость может только автор статьи или мастер." };
    }

    if (!canCreateWorldVisibility(viewer, parsed.value.visibility)) {
      return { error: "Секретной статью может сделать только мастер." };
    }
  }

  if (
    await titleTaken(
      session.campaign!.id,
      { userId: session.user.id, role: session.role },
      parsed.value.title,
      id,
    )
  ) {
    return { error: "Статья с таким названием уже есть." };
  }

  const prepared = await prepareWorldArticle(session, parsed.value, id);

  if (!prepared.ok) {
    return { error: prepared.error };
  }

  try {
    await getDb().transaction(async (tx) => {
      await tx
        .update(worldArticles)
        .set({
          type: prepared.value.type,
          title: prepared.value.title,
          summary: prepared.value.summary,
          body: prepared.value.body,
          visibility: prepared.value.visibility,
          parentId: prepared.value.parentId,
          raceId: prepared.value.raceId,
          images: prepared.value.images,
          coverUrl: prepared.value.coverUrl,
          updatedAt: new Date(),
        })
        .where(eq(worldArticles.id, id));

      await tx.delete(worldRelations).where(eq(worldRelations.sourceId, id));
      await tx.delete(worldArticleTags).where(eq(worldArticleTags.articleId, id));
      await tx.delete(worldCharacterLinks).where(eq(worldCharacterLinks.articleId, id));
      await tx.delete(worldItemLinks).where(eq(worldItemLinks.articleId, id));

      await saveLinks(tx, id, prepared.value);
    });
  } catch (error) {
    if (isUniqueViolation(error)) {
      return { error: "Статья с таким названием уже есть." };
    }

    throw error;
  }

  revalidatePath("/world");
  revalidatePath(`/world/${id}`);
  redirect(`/world/${id}`);
}

export async function deleteWorldArticleAction(formData: FormData): Promise<void> {
  const session = await requireSession();
  const id = String(formData.get("id") ?? "");

  if (!session.campaign) {
    redirect("/world");
  }

  const existing = await loadVisibleWorldArticle(session, id);

  if (!existing) {
    redirect("/world");
  }

  if (!canDeleteWorldArticle({ userId: session.user.id, role: session.role }, existing)) {
    redirect(`/world/${id}`);
  }

  const children = await countWorldChildren(id);

  if (children > 0) {
    redirect(`/world/${id}?error=children`);
  }

  await getDb()
    .delete(worldArticles)
    .where(and(eq(worldArticles.id, id), eq(worldArticles.campaignId, session.campaign.id)));

  revalidatePath("/world");
  redirect("/world");
}
