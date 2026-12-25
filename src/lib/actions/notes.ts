"use server";

import { databaseFailure } from "@/lib/safe-error";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { toggleNoteTask } from "@/lib/note-text";
import { isWorldId } from "@/lib/world-meta";
import { notes, noteFavorites } from "@/db/schema";
import { canEditNote, visibleNotesFilter } from "@/lib/notes";
import { parseNoteInput } from "@/lib/note-input";
import { requireSession, type Session } from "@/lib/auth";

const conflict = { error: "Заметка изменилась. Скопируйте свои правки и обновите страницу." };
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

  if (!isWorldId(id)) return null;
  const [note] = await getDb()
    .select()
    .from(notes)
    .where(and(eq(notes.id, id), eq(notes.campaignId,session.campaign.id), visibleNotesFilter({ userId: session.user.id, role: session.role })))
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
  try {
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
  } catch (error) {
    return databaseFailure("createNoteAction", error);
  }
}

export async function updateNoteAction(
  _prev: NoteActionState,
  formData: FormData,
): Promise<NoteActionState> {
  try {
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

    if (String(existing.revision) !== formData.get("revision")) return conflict;
    if(parsed.value.isPublic&&!existing.isPublic&&formData.get("publish")!=="yes")return {error:"Подтвердите публикацию заметки для всей группы."};
    const [saved] = await getDb().update(notes)
      .set({ ...parsed.value, revision: existing.revision + 1, updatedAt: new Date() })
      .where(noteScope(existing)).returning({ id: notes.id });
    if (!saved) return conflict;

    revalidatePath("/");
    revalidatePath("/notes");
    revalidatePath(`/notes/${id}`);
    redirect(`/notes/${id}`);
  } catch (error) {
    return databaseFailure("updateNoteAction", error);
  }
}

export async function deleteNoteAction(formData: FormData): Promise<void> {
  try {
    const session = await requireSession();
    const id = String(formData.get("id") ?? "");
    const existing = await loadVisibleNote(session, id);

    if (
      existing &&
      canEditNote({ userId: session.user.id, role: session.role }, existing)
    ) {
      if (String(existing.revision) !== formData.get("revision")) redirect("/notes?conflict=1");
      const [deleted] = await getDb().delete(notes).where(noteScope(existing)).returning({id:notes.id});
      if (!deleted) redirect("/notes?conflict=1");
      revalidatePath("/");
    revalidatePath("/notes");
    }

    redirect("/notes");
  } catch (error) {
    throw new Error(databaseFailure("deleteNoteAction", error).error);
  }
}

function noteScope(row: typeof notes.$inferSelect) {
  return and(eq(notes.id, row.id), eq(notes.campaignId, row.campaignId),
    eq(notes.createdBy, row.createdBy), eq(notes.revision, row.revision));
}

export async function setNoteVisibilityAction(_prev: NoteActionState, form: FormData): Promise<NoteActionState> {
  try {
    const session = await requireSession();
    const id = form.get("id");
    const target = form.get("visibility");
    if (!session.campaign || !isWorldId(id) || (target !== "private" && target !== "public")) return conflict;
    const revision = String(form.get("revision"));
    if (!/^\d{1,10}$/.test(revision) || Number(revision) >= 2147483647) return conflict;
    const isPublic = target === "public";
    if (isPublic && form.get("publish") !== "yes") return {error:"Подтвердите публикацию."};
    const [saved] = await getDb().update(notes)
      .set({isPublic, revision:Number(revision)+1, updatedAt:new Date()})
      .where(and(eq(notes.id,id),eq(notes.createdBy,session.user.id),eq(notes.campaignId,session.campaign.id),
        eq(notes.revision,Number(revision)),eq(notes.isPublic,!isPublic)))
      .returning({id:notes.id});
    if (!saved) return conflict;
    revalidatePath("/");
    revalidatePath("/notes");
    revalidatePath("/notes/" + id);
    return {};
  } catch (error) {
    return databaseFailure("setNoteVisibilityAction", error);
  }
}

export async function setNoteFavoriteAction(formData:FormData) {
  try {
    const session=await requireSession(), id=formData.get("id");
    if(!isWorldId(id)||!await loadVisibleNote(session,id)) return;
    const db=getDb(), condition=and(eq(noteFavorites.userId,session.user.id),eq(noteFavorites.noteId,id));
    if(formData.get("favorite")==="true") await db.insert(noteFavorites).values({userId:session.user.id,noteId:id}).onConflictDoNothing();
    else await db.delete(noteFavorites).where(condition);
    revalidatePath("/");revalidatePath("/notes");revalidatePath(`/notes/${id}`);
  } catch (error) {
    throw new Error(databaseFailure("setNoteFavoriteAction", error).error);
  }
}
export async function toggleNoteTaskAction(_prev:NoteActionState,formData:FormData):Promise<NoteActionState>{
  try {
    const session=await requireSession(),id=formData.get("id");
    if(!isWorldId(id))return {error:"Заметка недоступна."};
    const existing=await loadVisibleNote(session,id);
    if(!existing||existing.createdBy!==session.user.id)return {error:"Нет прав на изменение заметки."};
    if(String(existing.revision)!==formData.get("version"))return {error:"Заметка изменилась. Обновите страницу."};
    const index=Number(formData.get("index"));
    const body=toggleNoteTask(existing.body,index);
    if(body===null)return {error:"Пункт чек-листа не найден."};
    const [saved]=await getDb().update(notes).set({body,revision:existing.revision+1,updatedAt:new Date()}).where(noteScope(existing)).returning({id:notes.id});
    if(!saved)return {error:"Заметка изменилась. Обновите страницу."};
    revalidatePath("/");revalidatePath("/notes");revalidatePath(`/notes/${id}`);return {};
  } catch (error) {
    return databaseFailure("toggleNoteTaskAction", error);
  }
}
