"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { notes } from "@/db/schema";
import { canEditNote, visibleNotesFilter } from "@/lib/notes";
import { parseNoteInput } from "@/lib/note-input";
import { requireSession, type Session } from "@/lib/auth";

export type NoteActionState = { error?: string };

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

/** Заметка этой кампании, доступная пользователю: публичная или своя. */
async function loadVisibleNote(session: Session, id: string) {
  if (!session.campaign) {
    return null;
  }

  const [note] = await getDb()
    .select()
    .from(notes)
    .where(and(eq(notes.id, id), visibleNotesFilter({ userId: session.user.id, role: session.role })))
    .limit(1);

  if (!note || note.campaignId !== session.campaign.id) {
    return null;
  }

  return note;
}

export async function createNoteAction(
  _prev: NoteActionState,
  formData: FormData,
): Promise<NoteActionState> {
  const session = await requireSession();

  if (!session.campaign) {
    return { error: "Кампания не найдена." };
  }

  const parsed = parseNoteInput(readPayload(formData));

  if (!parsed.ok) {
    return { error: parsed.error };
  }

  const [created] = await getDb()
    .insert(notes)
    .values({
      campaignId: session.campaign.id,
      createdBy: session.user.id,
      ...parsed.value,
    })
    .returning({ id: notes.id });

  revalidatePath("/notes");
  redirect(`/notes/${created.id}`);
}

export async function updateNoteAction(
  _prev: NoteActionState,
  formData: FormData,
): Promise<NoteActionState> {
  const session = await requireSession();
  const id = String(formData.get("id") ?? "");
  const parsed = parseNoteInput(readPayload(formData));

  if (!parsed.ok) {
    return { error: parsed.error };
  }

  const existing = await loadVisibleNote(session, id);

  if (!existing) {
    return { error: "Заметка не найдена." };
  }

  if (!canEditNote({ userId: session.user.id, role: session.role }, existing)) {
    return { error: "Нет прав на редактирование этой заметки." };
  }

  await getDb()
    .update(notes)
    .set({ ...parsed.value, updatedAt: new Date() })
    .where(eq(notes.id, id));

  revalidatePath("/notes");
  revalidatePath(`/notes/${id}`);
  redirect(`/notes/${id}`);
}

export async function deleteNoteAction(formData: FormData): Promise<void> {
  const session = await requireSession();
  const id = String(formData.get("id") ?? "");
  const existing = await loadVisibleNote(session, id);

  if (
    existing &&
    canEditNote({ userId: session.user.id, role: session.role }, existing)
  ) {
    await getDb().delete(notes).where(eq(notes.id, id));
    revalidatePath("/notes");
  }

  redirect("/notes");
}

/** Быстрое переключение «личная ↔ публичная» без открытия формы. */
export async function toggleNoteVisibilityAction(formData: FormData): Promise<void> {
  const session = await requireSession();
  const id = String(formData.get("id") ?? "");
  const existing = await loadVisibleNote(session, id);

  if (
    !existing ||
    !canEditNote({ userId: session.user.id, role: session.role }, existing)
  ) {
    return;
  }

  await getDb()
    .update(notes)
    .set({ isPublic: !existing.isPublic, updatedAt: new Date() })
    .where(eq(notes.id, id));

  revalidatePath("/notes");
  revalidatePath(`/notes/${id}`);
}
