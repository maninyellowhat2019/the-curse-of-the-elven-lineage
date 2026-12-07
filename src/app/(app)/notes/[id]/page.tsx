import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { Eye, EyeOff, Globe, Lock, Pencil, Trash2 } from "lucide-react";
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
        <Link href="/notes" className="text-sm text-zinc-400 transition hover:text-zinc-200">
          ← Заметки
        </Link>

        {editable ? (
          <div className="flex flex-wrap gap-2">
            <form action={toggleNoteVisibilityAction}>
              <input type="hidden" name="id" value={row.id} />
              <button
                type="submit"
                className="inline-flex items-center gap-2 rounded-xl border border-line bg-panel-2 px-3 py-2 text-sm text-zinc-300 transition hover:border-accent/40"
              >
                {row.isPublic ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                {row.isPublic ? "Сделать личной" : "Сделать публичной"}
              </button>
            </form>

            <Link
              href={`/notes/${row.id}/edit`}
              className="inline-flex items-center gap-2 rounded-xl border border-line bg-panel-2 px-3 py-2 text-sm text-zinc-300 transition hover:border-accent/40"
            >
              <Pencil className="size-4" />
              Редактировать
            </Link>

            <form action={deleteNoteAction}>
              <input type="hidden" name="id" value={row.id} />
              <ConfirmDeleteButton
                message="Удалить заметку? Действие необратимо."
                className="inline-flex items-center gap-2 rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-300 transition hover:bg-red-500/20"
              >
                <Trash2 className="size-4" />
                Удалить
              </ConfirmDeleteButton>
            </form>
          </div>
        ) : null}
      </div>

      <article className="rounded-2xl border border-line bg-panel p-4 sm:p-6">
        <h1 className="text-2xl font-semibold tracking-tight">{row.title}</h1>

        <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-zinc-400">
          <span className="truncate">{row.authorName}</span>
          <span aria-hidden>·</span>
          <span className="text-xs text-zinc-500">Обновлено {formatNoteDateTime(row.updatedAt)}</span>
          <span
            className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] uppercase tracking-wide ${
              row.isPublic
                ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                : "border-line bg-panel-2 text-zinc-400"
            }`}
          >
            {row.isPublic ? <Globe className="size-3" /> : <Lock className="size-3" />}
            {row.isPublic ? "Публичная" : "Личная"}
          </span>
        </div>

        {row.body.trim() ? (
          <p className="mt-5 whitespace-pre-line text-sm leading-relaxed text-zinc-300">{row.body}</p>
        ) : (
          <p className="mt-5 text-sm text-zinc-500">Текст пока не заполнен.</p>
        )}
      </article>
    </div>
  );
}
