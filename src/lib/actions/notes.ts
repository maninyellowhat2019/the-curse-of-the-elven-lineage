"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { createHash } from "node:crypto";
import { toggleNoteTask } from "@/lib/note-text";
import { isWorldId } from "@/lib/world-meta";
import { notes, noteFavorites } from "@/db/schema";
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

  if(parsed.value.isPublic&&formData.get("publish")!=="yes")return {error:"Подтвердите публикацию заметки для всей группы."};
  const [created] = await getDb()
    .insert(notes)
    .values({
      campaignId: session.campaign.id,
      createdBy: session.user.id,
      ...parsed.value,
    })
    .returning({ id: notes.id });

  revalidatePath("/");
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

  if(parsed.value.isPublic&&!existing.isPublic&&formData.get("publish")!=="yes")return {error:"Подтвердите публикацию заметки для всей группы."};
  await getDb()
    .update(notes)
    .set({ ...parsed.value, updatedAt: new Date() })
    .where(eq(notes.id, id));

  revalidatePath("/");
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
    revalidatePath("/");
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

  revalidatePath("/");
  revalidatePath("/notes");
  revalidatePath(`/notes/${id}`);
}

export async function setNoteFavoriteAction(formData:FormData) {
  const session=await requireSession(), id=formData.get("id");
  if(!isWorldId(id)||!await loadVisibleNote(session,id)) return;
  const db=getDb(), condition=and(eq(noteFavorites.userId,session.user.id),eq(noteFavorites.noteId,id));
  if(formData.get("favorite")==="true") await db.insert(noteFavorites).values({userId:session.user.id,noteId:id}).onConflictDoNothing();
  else await db.delete(noteFavorites).where(condition);
  revalidatePath("/");revalidatePath("/notes");revalidatePath(`/notes/${id}`);
}
export async function toggleNoteTaskAction(_prev:NoteActionState,formData:FormData):Promise<NoteActionState>{
  const session=await requireSession(),id=formData.get("id");
  if(!isWorldId(id))return {error:"Заметка недоступна."};
  const existing=await loadVisibleNote(session,id);
  if(!existing||existing.createdBy!==session.user.id)return {error:"Нет прав на изменение заметки."};
  if(createHash("sha256").update(existing.body).digest("hex")!==formData.get("version"))return {error:"Заметка изменилась. Обновите страницу."};
  const index=Number(formData.get("index"));
  const body=toggleNoteTask(existing.body,index);
  if(body===null)return {error:"Пункт чек-листа не найден."};
  const [saved]=await getDb().update(notes).set({body,updatedAt:new Date()}).where(and(eq(notes.id,id),eq(notes.createdBy,session.user.id),eq(notes.body,existing.body))).returning({id:notes.id});
  if(!saved)return {error:"Заметка изменилась. Обновите страницу."};
  revalidatePath("/");revalidatePath("/notes");revalidatePath(`/notes/${id}`);return {};
}
