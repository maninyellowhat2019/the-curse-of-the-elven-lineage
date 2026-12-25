import {ActionProgress} from "@/components/navigation-progress";
import { ChapterLabel } from "@/components/folio";
import type { Metadata } from "next";
import Link from "@/components/navigation-progress";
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
        <Link href={`/notes/${note.id}`} className="text-sm text-muted transition hover:text-ink">
          ← К заметке
        </Link>
        <div className="mt-4"><ChapterLabel href="/notes" /></div>
        <h1 className="mt-2 break-words font-serif text-3xl font-semibold leading-tight sm:text-4xl">Редактирование: {note.title}</h1>
      </div>

      <NoteForm initial={noteToInput(note)} mode="edit" noteId={note.id} revision={note.revision} />

      <form action={deleteNoteAction} className="folio-frame rounded-2xl border border-danger/40 bg-panel p-4 sm:p-5"><ActionProgress/>
        <p className="text-sm font-medium">Удалить заметку</p>
        <p className="mt-1 text-sm text-muted">Заметка будет удалена без возможности восстановления.</p>
        <input type="hidden" name="id" value={note.id} />
              <input type="hidden" name="revision" value={note.revision} />
        <div className="mt-3">
          <ConfirmDeleteButton kind="note" objectName={note.title}>
            Удалить заметку
          </ConfirmDeleteButton>
        </div>
      </form>
    </div>
  );
}
