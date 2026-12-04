"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { items } from "@/db/schema";
import { canEditItem } from "@/lib/items";
import { parseItemInput } from "@/lib/item-input";
import { requireSession } from "@/lib/auth";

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

  const [created] = await getDb()
    .insert(items)
    .values({
      campaignId: session.campaign.id,
      createdBy: session.user.id,
      ...parsed.value,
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
  const parsed = parseItemInput(readPayload(formData));

  if (!parsed.ok) {
    return { error: parsed.error };
  }

  const db = getDb();
  const [existing] = await db.select().from(items).where(eq(items.id, id)).limit(1);

  if (!existing || !session.campaign || existing.campaignId !== session.campaign.id) {
    return { error: "Предмет не найден." };
  }

  if (!canEditItem({ userId: session.user.id, role: session.role }, existing)) {
    return { error: "Нет прав на редактирование этого предмета." };
  }

  await db
    .update(items)
    .set({ ...parsed.value, updatedAt: new Date() })
    .where(eq(items.id, id));

  revalidatePath("/items");
  revalidatePath(`/items/${id}`);
  redirect(`/items/${id}`);
}

export async function deleteItemAction(formData: FormData): Promise<void> {
  const session = await requireSession();
  const id = String(formData.get("id") ?? "");
  const db = getDb();
  const [existing] = await db.select().from(items).where(eq(items.id, id)).limit(1);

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
