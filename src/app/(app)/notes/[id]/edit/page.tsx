import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { notes } from "@/db/schema";
import { requireSession } from "@/lib/auth";
import { canEditNote, visibleNotesFilter } from "@/lib/notes";
import { noteToInput } from "@/lib/note-input";
import { deleteNoteAction } from "@/lib/actions/notes";
import { NoteForm } from "@/components/note/note-form";
import { ConfirmDeleteButton } from "@/components/confirm-delete-button";

export const metadata: Metadata = { title: "Редактирование заметки" };

export default async function EditNotePage({ params }: { params: Promise<{ id: string }> }) {
  const session = await requireSession();

  if (!session.campaign) {
    notFound();
  }

  const { id } = await params;
  const viewer = { userId: session.user.id, role: session.role };
  const [note] = await getDb()
    .select()
    .from(notes)
    .where(and(eq(notes.id, id), visibleNotesFilter(viewer)))
    .limit(1);

  if (!note || note.campaignId !== session.campaign.id || !canEditNote(viewer, note)) {
    notFound();
  }

  return (
    <div className="space-y-5">
      <div>
        <Link href={`/notes/${note.id}`} className="text-sm text-zinc-400 transition hover:text-zinc-200">
          ← К заметке
        </Link>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight">Редактирование: {note.title}</h1>
      </div>

      <NoteForm initial={noteToInput(note)} mode="edit" noteId={note.id} />

      <form action={deleteNoteAction} className="rounded-2xl border border-line bg-panel p-4">
        <p className="text-sm font-medium">Удалить заметку</p>
        <p className="mt-1 text-sm text-zinc-400">Заметка будет удалена без возможности восстановления.</p>
        <input type="hidden" name="id" value={note.id} />
        <div className="mt-3">
          <ConfirmDeleteButton message="Удалить заметку? Действие необратимо.">
            Удалить заметку
          </ConfirmDeleteButton>
        </div>
      </form>
    </div>
  );
}
