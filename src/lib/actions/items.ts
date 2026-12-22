"use server";

import { storeImage } from "@/lib/media-storage.mjs";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { eq, getTableColumns, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { characters, items } from "@/db/schema";
import { canEditItem } from "@/lib/items";
import { canViewCharacter } from "@/lib/characters";
import { parseItemInput } from "@/lib/item-input";
import { requireSession, type Session } from "@/lib/auth";

export type ItemActionState = { error?: string };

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

/**
 * Новый владелец должен быть видимым персонажем этой кампании.
 * Уже стоящего владельца можно оставить, даже если персонажа скрыли.
 */
async function ownerError(
  session: Session,
  ownerCharacterId: string,
  keepId?: string | null,
): Promise<string | null> {
  if (!ownerCharacterId || !session.campaign || ownerCharacterId === keepId) {
    return null;
  }

  const [character] = await getDb()
    .select({ campaignId: characters.campaignId, ownerId: characters.ownerId, isHidden: characters.isHidden })
    .from(characters)
    .where(eq(characters.id, ownerCharacterId))
    .limit(1);

  if (
    !character ||
    character.campaignId !== session.campaign.id ||
    !canViewCharacter({ userId: session.user.id, role: session.role }, character)
  ) {
    return "Выбранный персонаж недоступен.";
  }

  return null;
}

export async function createItemAction(
  _prev: ItemActionState,
  formData: FormData,
): Promise<ItemActionState> {
  const session = await requireSession();

  if (!session.campaign) {
    return { error: "Кампания не найдена." };
  }

  const parsed = parseItemInput(readPayload(formData));

  if (!parsed.ok) {
    return { error: parsed.error };
  }

  const ownerProblem = await ownerError(session, parsed.value.ownerCharacterId);

  if (ownerProblem) {
    return { error: ownerProblem };
  }

  try { parsed.value.portraitUrl=await storeImage(parsed.value.portraitUrl,session.campaign.id); } catch { return {error:"Не удалось сохранить изображение. Повторите попытку."}; }
  const [created] = await getDb()
    .insert(items)
    .values({
      campaignId: session.campaign.id,
      createdBy: session.user.id,
      ...parsed.value,
      ownerCharacterId: parsed.value.ownerCharacterId || null,
    })
    .returning({ id: items.id });

  revalidatePath("/items");
  redirect(`/items/${created.id}`);
}

export async function updateItemAction(
  _prev: ItemActionState,
  formData: FormData,
): Promise<ItemActionState> {
  const session = await requireSession();
  const id = String(formData.get("id") ?? "");
  const raw=readPayload(formData);
  const parsed = parseItemInput(raw);

  if (!parsed.ok) {
    return { error: parsed.error };
  }

  const db = getDb();
  const [existing] = await db.select({...getTableColumns(items),portraitUrl:sql<string>`''`}).from(items).where(eq(items.id, id)).limit(1);

  if (!existing || !session.campaign || existing.campaignId !== session.campaign.id) {
    return { error: "Предмет не найден." };
  }

  if (!canEditItem({ userId: session.user.id, role: session.role }, existing)) {
    return { error: "Нет прав на редактирование этого предмета." };
  }

  const keepOwner=(raw as {preserveOwner?:unknown})?.preserveOwner===true&&!parsed.value.ownerCharacterId;
  const ownerProblem = await ownerError(
    session,
    keepOwner?existing.ownerCharacterId??"":parsed.value.ownerCharacterId,
    existing.ownerCharacterId,
  );

  if (ownerProblem) {
    return { error: ownerProblem };
  }

  const keepPortrait=(raw as {preservePortrait?:unknown})?.preservePortrait===true&&!parsed.value.portraitUrl;
  if (!keepPortrait) {try { parsed.value.portraitUrl=await storeImage(parsed.value.portraitUrl,session.campaign.id); } catch {return {error:"Не удалось сохранить изображение. Повторите попытку."};}}
  await db
    .update(items)
    .set({
      ...parsed.value,
      portraitUrl:keepPortrait?undefined:parsed.value.portraitUrl,
      ownerCharacterId: keepOwner?existing.ownerCharacterId:parsed.value.ownerCharacterId || null,
      updatedAt: new Date(),
    })
    .where(eq(items.id, id));

  revalidatePath("/items");
  revalidatePath(`/items/${id}`);
  redirect(`/items/${id}`);
}

export async function deleteItemAction(formData: FormData): Promise<void> {
  const session = await requireSession();
  const id = String(formData.get("id") ?? "");
  const db = getDb();
  const [existing] = await db.select({...getTableColumns(items),portraitUrl:sql<string>`''`}).from(items).where(eq(items.id, id)).limit(1);

  if (
    existing &&
    session.campaign &&
    existing.campaignId === session.campaign.id &&
    canEditItem({ userId: session.user.id, role: session.role }, existing)
  ) {
    await db.delete(items).where(eq(items.id, id));
    revalidatePath("/items");
    redirect("/items");
  }

  redirect(`/items/${id}`);
}
