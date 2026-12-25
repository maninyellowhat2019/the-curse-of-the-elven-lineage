"use server";

import { databaseFailure } from "@/lib/safe-error";

import { storeImage } from "@/lib/media-storage.mjs";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { isWorldId } from "@/lib/world-meta";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { characters, items } from "@/db/schema";
import { canEditItem } from "@/lib/items";
import { itemOwnerVisible } from "@/lib/card";
import { and } from "drizzle-orm";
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
): Promise<string | null> {
  if (!ownerCharacterId || !session.campaign) {
    return null;
  }

  const [character] = await getDb()
    .select({ campaignId: characters.campaignId, ownerId: characters.ownerId, isHidden: characters.isHidden })
    .from(characters)
    .where(and(eq(characters.id, ownerCharacterId),itemOwnerVisible(session.user.id)))
    .limit(1);

  if (
    !character ||
    character.campaignId !== session.campaign.id
  ) {
    return "Выбранный персонаж недоступен.";
  }

  return null;
}

export async function createItemAction(
  _prev: ItemActionState,
  formData: FormData,
): Promise<ItemActionState> {
  try {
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
  } catch (error) {
    return databaseFailure("createItemAction", error);
  }
}

export async function updateItemAction(
  _prev: ItemActionState,
  formData: FormData,
): Promise<ItemActionState> {
  try {
    const session = await requireSession();
    const id = String(formData.get("id") ?? "");
    const raw=readPayload(formData);
    const parsed = parseItemInput(raw);

    if (!parsed.ok) {
      return { error: parsed.error };
    }

    const db = getDb();
    const [existing] = session.campaign && isWorldId(id) ? await db.select({
      campaignId:items.campaignId, createdBy:items.createdBy, revision:items.revision
    }).from(items).where(and(eq(items.id,id),eq(items.campaignId,session.campaign.id))).limit(1) : [];

    if (!existing || !session.campaign || existing.campaignId !== session.campaign.id) {
      return { error: "Предмет не найден." };
    }

    if (!canEditItem({ userId: session.user.id, role: session.role }, existing)) {
      return { error: "Нет прав на редактирование этого предмета." };
    }

    const conflict = {error:"Предмет изменился. Скопируйте свои правки и обновите страницу."};
    if (String(existing.revision) !== formData.get("revision")) return conflict;
    const keepOwner=(raw as {preserveOwner?:unknown})?.preserveOwner===true&&!parsed.value.ownerCharacterId;
    const ownerProblem = keepOwner ? null : await ownerError(session, parsed.value.ownerCharacterId);

    if (ownerProblem) {
      return { error: ownerProblem };
    }

    const keepPortrait=(raw as {preservePortrait?:unknown})?.preservePortrait===true&&!parsed.value.portraitUrl;
    if (!keepPortrait) {try { parsed.value.portraitUrl=await storeImage(parsed.value.portraitUrl,session.campaign.id); } catch {return {error:"Не удалось сохранить изображение. Повторите попытку."};}}
    const [saved] = await db
      .update(items)
      .set({
        ...parsed.value,
        portraitUrl:keepPortrait?undefined:parsed.value.portraitUrl,
        ownerCharacterId: keepOwner?undefined:parsed.value.ownerCharacterId || null,
        revision: existing.revision+1,
        updatedAt: new Date(),
      })
      .where(and(eq(items.id,id), eq(items.campaignId,existing.campaignId),
        eq(items.createdBy,existing.createdBy), eq(items.revision,existing.revision)))
      .returning({id:items.id});
    if (!saved) return conflict;

    revalidatePath("/items");
    revalidatePath(`/items/${id}`);
    redirect(`/items/${id}`);
  } catch (error) {
    return databaseFailure("updateItemAction", error);
  }
}

export async function deleteItemAction(formData: FormData): Promise<void> {
  try {
    const session = await requireSession();
    const id = String(formData.get("id") ?? "");
    const db = getDb();
    const [existing] = session.campaign && isWorldId(id) ? await db.select({
      campaignId:items.campaignId, createdBy:items.createdBy, revision:items.revision
    }).from(items).where(and(eq(items.id,id),eq(items.campaignId,session.campaign.id))).limit(1) : [];

    if (
      existing &&
      session.campaign &&
      existing.campaignId === session.campaign.id &&
      canEditItem({ userId: session.user.id, role: session.role }, existing)
    ) {
      if (String(existing.revision) !== formData.get("revision")) redirect("/items?conflict=1");
      const [deleted] = await db.delete(items).where(and(eq(items.id,id),eq(items.campaignId,existing.campaignId),
        eq(items.createdBy,existing.createdBy),eq(items.revision,existing.revision))).returning({id:items.id});
      if (!deleted) redirect("/items?conflict=1");
      revalidatePath("/items");
      redirect("/items");
    }

    redirect(`/items/${id}`);
  } catch (error) {
    throw new Error(databaseFailure("deleteItemAction", error).error);
  }
}
