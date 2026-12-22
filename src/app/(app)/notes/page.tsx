import {timedRead} from "@/lib/performance";
import {Pagination} from "@/components/pagination";
import {PAGE_SIZE,pageNumber} from "@/lib/pagination";
import {PendingButton} from "@/components/pending-button";
import {FilterForm,FilterButton} from "@/components/filter-form";
import {ActionProgress} from "@/components/navigation-progress";
import { ChapterLabel, FolioMark } from "@/components/folio";
import { NoteSeal } from "@/components/folio-journal";
import type { Metadata } from "next";
import Link from "@/components/navigation-progress";
import { Eye, EyeOff, Pencil, Plus, Search, Trash2, X } from "lucide-react";
import { and, desc, eq, ilike, or, isNotNull, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { FavoriteButton } from "@/components/note/favorite-button";
import { notes, users, noteFavorites } from "@/db/schema";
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
  "w-full rounded-xl border border-line bg-panel-2 px-3 py-2.5 text-base text-ink outline-none transition placeholder:text-muted focus:border-accent/60 focus:ring-2 focus:ring-accent/15";

const actionClass =
  "inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-line bg-panel-2 px-2.5 py-2 text-xs text-muted transition hover:border-accent/40 hover:text-ink";

export default async function NotesPage({
  searchParams,
}: {
  searchParams: Promise<{ author?: string; q?:string; view?:string;page?:string }>;
}) {
  const session = await requireSession();

  if (!session.campaign) {
    return <p className="text-sm text-muted">Кампания не найдена.</p>;
  }

  const params = await searchParams;
  const page=pageNumber(params.page);
  const viewer = { userId: session.user.id, role: session.role };
  const authors = await loadNoteAuthors(session.campaign.id);
  const requestedAuthor = params.author;
  const authorId = authors.some((author) => author.id === requestedAuthor) ? requestedAuthor : null;

  const q=typeof params.q==="string"?params.q.trim().slice(0,100):"";
  const view=["mine","public","private","favorites"].includes(params.view??"")?params.view:"";
  const conditions = [eq(notes.campaignId, session.campaign.id), visibleNotesFilter(viewer)];

  if (authorId) {
    conditions.push(eq(notes.createdBy, authorId));
  }

  if(q){const pattern="%"+q.replace(/[\\%_]/g,x=>"\\"+x)+"%";conditions.push(or(ilike(notes.title,pattern),ilike(notes.body,pattern)));}
  if(view==="mine")conditions.push(eq(notes.createdBy,session.user.id));
  if(view==="public")conditions.push(eq(notes.isPublic,true));
  if(view==="private")conditions.push(eq(notes.isPublic,false),eq(notes.createdBy,session.user.id));
  if(view==="favorites")conditions.push(isNotNull(noteFavorites.noteId));
  const results =await timedRead("notes.list",getDb()
    .select({
      id: notes.id,
      title: notes.title,
      body: sql<string>`left(trim(regexp_replace(${notes.body},'[[:space:]]+',' ','g')),181)`,
      isPublic: notes.isPublic,
      createdBy: notes.createdBy,
      updatedAt: notes.updatedAt,
      authorName: users.displayName,
      favorite: noteFavorites.noteId,
    })
    .from(notes)
    .innerJoin(users, eq(users.id, notes.createdBy))
    .leftJoin(noteFavorites,and(eq(noteFavorites.noteId,notes.id),eq(noteFavorites.userId,session.user.id)))
    .where(and(...conditions))
    .orderBy(desc(notes.updatedAt),desc(notes.id)).limit(PAGE_SIZE+1).offset((page-1)*PAGE_SIZE));
  const hasNext=results.length>PAGE_SIZE, rows=results.slice(0,PAGE_SIZE);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <ChapterLabel href="/notes" />
          <h1 className="font-serif text-3xl font-semibold leading-tight sm:text-4xl">Заметки</h1>
          <p className="mt-1 text-sm text-muted">
            Личные записи и заметки, которыми хочется поделиться с группой.
          </p>
        </div>

        <Link
          href="/notes/new"
          className="inline-flex items-center gap-2 min-h-11 rounded-xl bg-accent px-4 py-2.5 text-sm font-semibold text-action-ink transition hover:bg-accent/90"
        >
          <Plus className="size-4" />
          Новая заметка
        </Link>
      </div>

      <FilterForm key={JSON.stringify([authorId,q,view])} action="/notes" className="folio-frame folio-paper-shadow rounded-2xl border border-line bg-panel p-4 sm:p-5">
        <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-accent">Поиск и фильтры</p>
        <div className="grid gap-2 sm:grid-cols-2">
          <input type="search" name="q" defaultValue={q} aria-label="Поиск заметок" placeholder="Поиск по тексту и заголовку" className={inputClass}/>
          <select name="view" defaultValue={view} aria-label="Видимость и избранное" className={inputClass}><option value="">Все заметки</option><option value="mine">Мои</option><option value="public">Публичные</option><option value="private">Личные</option><option value="favorites">Избранные</option></select>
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

          <FilterButton
            type="submit"
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-line bg-panel-2 px-4 py-2 text-sm text-ink transition hover:border-accent/40"
          >
            <Search className="size-4" />
            Показать
          </FilterButton>
        </div>

        {(authorId||q||view) ? (
          <Link
            href="/notes"
            className="mt-2 inline-flex items-center gap-1.5 text-xs text-muted transition hover:text-ink"
          >
            <X className="size-3.5" />
            Сбросить фильтр
          </Link>
        ) : null}
      </FilterForm>

      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="folio-section-title min-w-0 flex-1 font-serif text-2xl font-semibold sm:text-3xl">
          <FolioMark kind="quill" className="size-6 text-accent" />
          Архив записей
        </h2>
        <span className="text-xs tabular-nums text-muted">Записей: {rows.length}</span>
      </div>

      {rows.length === 0 ? (
        <div className="folio-frame folio-paper-shadow rounded-2xl border border-line bg-panel p-8 text-center">
          <FolioMark kind="quill" className="mx-auto mb-3 size-8 text-accent" />
          <p className="text-sm text-muted">
            {(authorId||q||view)
              ? "Нет заметок по выбранным фильтрам."
              : "Заметок пока нет. Начните с итогов последней встречи."}
          </p>
          <Link
            href={(authorId||q||view) ? "/notes" : "/notes/new"}
            className="mt-3 inline-block text-sm font-medium text-accent hover:underline"
          >
            {(authorId||q||view) ? "Показать все заметки" : "Создать первую заметку"}
          </Link>
        </div>
      ) : (
        <div className="grid gap-4 xl:grid-cols-2">
          {rows.map((note) => {
            const editable = canEditNote(viewer, note);
            const excerpt = noteExcerpt(note.body);

            return (
              <article key={note.id} className="folio-frame folio-paper-shadow flex min-w-0 flex-col rounded-2xl border border-line bg-panel p-4 sm:p-5">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <FolioMark kind="quill" className="size-6 text-accent" />
                  <div className="flex items-center gap-2"><FavoriteButton id={note.id} favorite={!!note.favorite}/><NoteSeal isPublic={note.isPublic} /></div>
                </div>
                <h3 className="break-words font-serif text-2xl font-semibold leading-tight">
                  <Link href={`/notes/${note.id}`} className="transition hover:text-accent">{note.title}</Link>
                </h3>

                <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
                  <span className="truncate">{note.authorName}</span>
                  <span aria-hidden>·</span>
                  <span>{formatNoteDate(note.updatedAt)}</span>
                </div>

                {excerpt ? (
                  <p className="mt-3 line-clamp-3 break-words text-sm leading-relaxed text-ink">{excerpt}</p>
                ) : null}

                <div className="flex-1" />
                {editable ? (
                  <div className="mt-4 flex flex-wrap gap-2 border-t border-line pt-3">
                    <form action={toggleNoteVisibilityAction}><ActionProgress/>
                      <input type="hidden" name="id" value={note.id} />
                      <PendingButton type="submit" className={actionClass}>
                        {note.isPublic ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}
                        {note.isPublic ? "Сделать личной" : "Сделать публичной"}
                      </PendingButton>
                    </form>

                    <Link href={`/notes/${note.id}/edit`} className={actionClass}>
                      <Pencil className="size-3.5" />
                      Редактировать
                    </Link>

                    <form action={deleteNoteAction}><ActionProgress/>
                      <input type="hidden" name="id" value={note.id} />
                      <ConfirmDeleteButton
                        message="Удалить заметку? Действие необратимо."
                        className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-danger/30 bg-danger/10 px-2.5 py-2 text-xs text-danger-ink transition hover:bg-danger/20"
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
      <Pagination path="/notes" filters={{author:authorId,q,view}} page={page} hasNext={hasNext}/>
    </div>
  );
}
