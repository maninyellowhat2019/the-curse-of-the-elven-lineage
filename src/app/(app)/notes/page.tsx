import { ChapterLabel } from "@/components/folio";
import type { Metadata } from "next";
import Link from "next/link";
import { Eye, EyeOff, Globe, Lock, Pencil, Plus, Search, Trash2, X } from "lucide-react";
import { and, desc, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { notes, users } from "@/db/schema";
import { requireSession } from "@/lib/auth";
import {
  canEditNote,
  formatNoteDate,
  loadNoteAuthors,
  noteExcerpt,
  visibleNotesFilter,
} from "@/lib/notes";
import { deleteNoteAction, toggleNoteVisibilityAction } from "@/lib/actions/notes";
import { ConfirmDeleteButton } from "@/components/confirm-delete-button";

export const metadata: Metadata = { title: "Заметки" };

const inputClass =
  "w-full rounded-xl border border-line bg-panel-2 px-3 py-2 text-sm text-zinc-100 outline-none transition placeholder:text-zinc-600 focus:border-accent/60 focus:ring-2 focus:ring-accent/15";

const actionClass =
  "inline-flex items-center gap-1.5 rounded-lg border border-line bg-panel-2 px-2.5 py-1.5 text-xs text-zinc-400 transition hover:border-accent/40 hover:text-zinc-200";

export default async function NotesPage({
  searchParams,
}: {
  searchParams: Promise<{ author?: string }>;
}) {
  const session = await requireSession();

  if (!session.campaign) {
    return <p className="text-sm text-zinc-400">Кампания не найдена.</p>;
  }

  const params = await searchParams;
  const viewer = { userId: session.user.id, role: session.role };
  const authors = await loadNoteAuthors(session.campaign.id);
  const requestedAuthor = params.author;
  const authorId = authors.some((author) => author.id === requestedAuthor) ? requestedAuthor : null;

  const conditions = [eq(notes.campaignId, session.campaign.id), visibleNotesFilter(viewer)];

  if (authorId) {
    conditions.push(eq(notes.createdBy, authorId));
  }

  const rows = await getDb()
    .select({
      id: notes.id,
      title: notes.title,
      body: notes.body,
      isPublic: notes.isPublic,
      createdBy: notes.createdBy,
      updatedAt: notes.updatedAt,
      authorName: users.displayName,
    })
    .from(notes)
    .innerJoin(users, eq(users.id, notes.createdBy))
    .where(and(...conditions))
    .orderBy(desc(notes.updatedAt));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <ChapterLabel href="/notes" />
          <h1 className="font-serif text-3xl font-semibold leading-tight sm:text-4xl">Заметки</h1>
          <p className="mt-1 text-sm text-zinc-400">
            Личные записи и заметки, которыми хочется поделиться с группой.
          </p>
        </div>

        <Link
          href="/notes/new"
          className="inline-flex items-center gap-2 rounded-xl bg-accent px-4 py-2 text-sm font-semibold text-action-ink transition hover:bg-accent/90"
        >
          <Plus className="size-4" />
          Новая заметка
        </Link>
      </div>

      <form action="/notes" className="rounded-2xl border border-line bg-panel p-3 sm:p-4">
        <div className="grid gap-2 sm:grid-cols-[1fr_auto]">
          <select
            name="author"
            defaultValue={authorId ?? ""}
            className={inputClass}
            aria-label="Автор заметки"
          >
            <option value="">Все авторы</option>
            {authors.map((author) => (
              <option key={author.id} value={author.id}>
                {author.name}
                {author.role === "DM" ? " (мастер)" : ""}
              </option>
            ))}
          </select>

          <button
            type="submit"
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-line bg-panel-2 px-4 py-2 text-sm text-zinc-300 transition hover:border-accent/40"
          >
            <Search className="size-4" />
            Показать
          </button>
        </div>

        {authorId ? (
          <Link
            href="/notes"
            className="mt-2 inline-flex items-center gap-1.5 text-xs text-zinc-500 transition hover:text-zinc-200"
          >
            <X className="size-3.5" />
            Сбросить фильтр
          </Link>
        ) : null}
      </form>

      {rows.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-line bg-panel p-8 text-center">
          <p className="text-sm text-zinc-400">
            {authorId
              ? "У этого автора нет доступных заметок."
              : "Заметок пока нет. Начните с итогов последней встречи."}
          </p>
          <Link
            href={authorId ? "/notes" : "/notes/new"}
            className="mt-3 inline-block text-sm font-medium text-accent hover:underline"
          >
            {authorId ? "Показать все заметки" : "Создать первую заметку"}
          </Link>
        </div>
      ) : (
        <div className="space-y-3">
          {rows.map((note) => {
            const editable = canEditNote(viewer, note);
            const excerpt = noteExcerpt(note.body);

            return (
              <article key={note.id} className="rounded-2xl border border-line bg-panel p-4">
                <Link
                  href={`/notes/${note.id}`}
                  className="block truncate font-medium transition hover:text-accent"
                >
                  {note.title}
                </Link>

                <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-zinc-500">
                  <span className="truncate">{note.authorName}</span>
                  <span aria-hidden>·</span>
                  <span>{formatNoteDate(note.updatedAt)}</span>
                  <span
                    className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] uppercase tracking-wide ${
                      note.isPublic
                        ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                        : "border-line bg-panel-2 text-zinc-400"
                    }`}
                  >
                    {note.isPublic ? <Globe className="size-3" /> : <Lock className="size-3" />}
                    {note.isPublic ? "Публичная" : "Личная"}
                  </span>
                </div>

                {excerpt ? (
                  <p className="mt-2 line-clamp-2 text-sm text-zinc-400">{excerpt}</p>
                ) : null}

                {editable ? (
                  <div className="mt-3 flex flex-wrap gap-2">
                    <form action={toggleNoteVisibilityAction}>
                      <input type="hidden" name="id" value={note.id} />
                      <button type="submit" className={actionClass}>
                        {note.isPublic ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}
                        {note.isPublic ? "Сделать личной" : "Сделать публичной"}
                      </button>
                    </form>

                    <Link href={`/notes/${note.id}/edit`} className={actionClass}>
                      <Pencil className="size-3.5" />
                      Редактировать
                    </Link>

                    <form action={deleteNoteAction}>
                      <input type="hidden" name="id" value={note.id} />
                      <ConfirmDeleteButton
                        message="Удалить заметку? Действие необратимо."
                        className="inline-flex items-center gap-1.5 rounded-lg border border-red-500/30 bg-red-500/10 px-2.5 py-1.5 text-xs text-red-300 transition hover:bg-red-500/20"
                      >
                        <Trash2 className="size-3.5" />
                        Удалить
                      </ConfirmDeleteButton>
                    </form>
                  </div>
                ) : null}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
