import { ChapterLabel } from "@/components/folio";
import { JournalRule, NoteSeal } from "@/components/folio-journal";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { Eye, EyeOff, Pencil, Trash2 } from "lucide-react";
import { getDb } from "@/db";
import { notes, users } from "@/db/schema";
import { requireSession } from "@/lib/auth";
import { canEditNote, formatNoteDateTime, visibleNotesFilter } from "@/lib/notes";
import { deleteNoteAction, toggleNoteVisibilityAction } from "@/lib/actions/notes";
import { ConfirmDeleteButton } from "@/components/confirm-delete-button";

export const metadata: Metadata = { title: "Заметка" };

export default async function NotePage({ params }: { params: Promise<{ id: string }> }) {
  const session = await requireSession();

  if (!session.campaign) {
    notFound();
  }

  const { id } = await params;
  const viewer = { userId: session.user.id, role: session.role };
  const [row] = await getDb()
    .select({
      id: notes.id,
      campaignId: notes.campaignId,
      createdBy: notes.createdBy,
      title: notes.title,
      body: notes.body,
      isPublic: notes.isPublic,
      createdAt: notes.createdAt,
      updatedAt: notes.updatedAt,
      authorName: users.displayName,
    })
    .from(notes)
    .innerJoin(users, eq(users.id, notes.createdBy))
    .where(and(eq(notes.id, id), visibleNotesFilter(viewer)))
    .limit(1);

  if (!row || row.campaignId !== session.campaign.id) {
    notFound();
  }

  const editable = canEditNote(viewer, row);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link href="/notes" className="text-sm text-muted transition hover:text-ink">
          ← Заметки
        </Link>

        {editable ? (
          <div className="flex flex-wrap gap-2">
            <form action={toggleNoteVisibilityAction}>
              <input type="hidden" name="id" value={row.id} />
              <button
                type="submit"
                className="inline-flex items-center gap-2 min-h-11 rounded-xl border border-line bg-panel-2 px-3 py-2 text-sm text-ink transition hover:border-accent/40"
              >
                {row.isPublic ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                {row.isPublic ? "Сделать личной" : "Сделать публичной"}
              </button>
            </form>

            <Link
              href={`/notes/${row.id}/edit`}
              className="inline-flex items-center gap-2 min-h-11 rounded-xl border border-line bg-panel-2 px-3 py-2 text-sm text-ink transition hover:border-accent/40"
            >
              <Pencil className="size-4" />
              Редактировать
            </Link>

            <form action={deleteNoteAction}>
              <input type="hidden" name="id" value={row.id} />
              <ConfirmDeleteButton
                message="Удалить заметку? Действие необратимо."
                className="inline-flex items-center gap-2 min-h-11 rounded-xl border border-danger/30 bg-danger/10 px-3 py-2 text-sm text-danger-ink transition hover:bg-danger/20"
              >
                <Trash2 className="size-4" />
                Удалить
              </ConfirmDeleteButton>
            </form>
          </div>
        ) : null}
      </div>

      <article className="folio-frame folio-paper-shadow rounded-2xl border border-line bg-panel p-5 sm:p-8">
        <ChapterLabel href="/notes" />
        <h1 className="break-words font-serif text-3xl font-semibold leading-tight sm:text-4xl">{row.title}</h1>

        <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted">
          <span className="truncate">{row.authorName}</span>
          <span aria-hidden>·</span>
          <span className="text-xs text-muted">Обновлено {formatNoteDateTime(row.updatedAt)}</span>
          <NoteSeal isPublic={row.isPublic} />
        </div>

        <JournalRule kind="quill" />
        {row.body.trim() ? (
          <p className="folio-journal-prose whitespace-pre-wrap text-base text-ink">{row.body}</p>
        ) : (
          <p className="text-sm text-muted">Текст пока не заполнен.</p>
        )}
      </article>
    </div>
  );
}
