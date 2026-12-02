"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, count, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { characters } from "@/db/schema";
import { canCreateKind, canEditCharacter } from "@/lib/characters";
import { MAX_PC_PER_PLAYER, parseCharacterInput } from "@/lib/character-input";
import { requireSession } from "@/lib/auth";

export type CharacterActionState = { error?: string };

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

export async function createCharacterAction(
  _prev: CharacterActionState,
  formData: FormData,
): Promise<CharacterActionState> {
  const session = await requireSession();

  if (!session.campaign) {
    return { error: "Кампания не найдена." };
  }

  const parsed = parseCharacterInput(readPayload(formData));

  if (!parsed.ok) {
    return { error: parsed.error };
  }

  const input = parsed.value;

  if (!canCreateKind(session.role, input.kind)) {
    return { error: "Только мастер может создавать NPC." };
  }

  const db = getDb();

  if (input.kind === "PC") {
    const [{ value: pcCount }] = await db
      .select({ value: count() })
      .from(characters)
      .where(and(eq(characters.ownerId, session.user.id), eq(characters.kind, "PC")));

    if (pcCount >= MAX_PC_PER_PLAYER) {
      return { error: `Можно создать не больше ${MAX_PC_PER_PLAYER} личных персонажей.` };
    }
  }

  const [created] = await db
    .insert(characters)
    .values({
      campaignId: session.campaign.id,
      ownerId: session.user.id,
      ...input,
    })
    .returning({ id: characters.id });

  revalidatePath("/characters");
  redirect(`/characters/${created.id}`);
}

export async function updateCharacterAction(
  _prev: CharacterActionState,
  formData: FormData,
): Promise<CharacterActionState> {
  const session = await requireSession();
  const id = String(formData.get("id") ?? "");
  const parsed = parseCharacterInput(readPayload(formData));

  if (!parsed.ok) {
    return { error: parsed.error };
  }

  const db = getDb();
  const [existing] = await db.select().from(characters).where(eq(characters.id, id)).limit(1);

  if (!existing) {
    return { error: "Персонаж не найден." };
  }

  if (!canEditCharacter({ userId: session.user.id, role: session.role }, existing)) {
    return { error: "Нет прав на редактирование этого персонажа." };
  }

  await db
    .update(characters)
    .set({
      ...parsed.value,
      // Тип персонажа не меняется после создания.
      kind: existing.kind,
      updatedAt: new Date(),
    })
    .where(eq(characters.id, id));

  revalidatePath("/characters");
  revalidatePath(`/characters/${id}`);
  redirect(`/characters/${id}`);
}

export async function deleteCharacterAction(formData: FormData): Promise<void> {
  const session = await requireSession();
  const id = String(formData.get("id") ?? "");
  const backToNpc = formData.get("tab") === "npc";
  const db = getDb();
  const [existing] = await db.select().from(characters).where(eq(characters.id, id)).limit(1);

  if (existing && canEditCharacter({ userId: session.user.id, role: session.role }, existing)) {
    await db.delete(characters).where(eq(characters.id, id));
    revalidatePath("/characters");
    redirect(backToNpc ? "/characters?tab=npc" : "/characters");
  }

  redirect(`/characters/${id}`);
}

/** Быстрое скрытие/показ карточки из списка. Доступно только владельцу. */
export async function toggleCharacterHiddenAction(formData: FormData): Promise<void> {
  const session = await requireSession();
  const id = String(formData.get("id") ?? "");
  const hidden = formData.get("hidden") === "true";

  if (!session.campaign) {
    return;
  }

  const db = getDb();
  const [existing] = await db.select().from(characters).where(eq(characters.id, id)).limit(1);

  if (!existing || existing.campaignId !== session.campaign.id) {
    return;
  }

  if (!canEditCharacter({ userId: session.user.id, role: session.role }, existing)) {
    return;
  }

  await db
    .update(characters)
    .set({ isHidden: hidden, updatedAt: new Date() })
    .where(eq(characters.id, id));

  revalidatePath("/characters");
  revalidatePath(`/characters/${id}`);
}
