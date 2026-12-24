import {timedRead} from "@/lib/performance";
import {Pagination} from "@/components/pagination";
import {PAGE_SIZE,pageNumber} from "@/lib/pagination";
import {FilterForm,FilterButton} from "@/components/filter-form";
import {ActionProgress} from "@/components/navigation-progress";
import { ChapterLabel, FolioMark } from "@/components/folio";
import { MeetingDateStamp } from "@/components/folio-journal";
import type { Metadata } from "next";
import Link from "@/components/navigation-progress";
import { and, desc, eq, sql } from "drizzle-orm";
import {
  ArrowRight,
  CalendarDays,
  Inbox,
  MessageSquarePlus,
  Pencil,
  Plus,
  Trash2,
} from "lucide-react";
import { getDb } from "@/db";
import { meetings, requests, users } from "@/db/schema";
import { requireSession } from "@/lib/auth";
import {
  canManageMeeting,
  requestCounts,
  formatCalendarDateTime,
  formatMeetingDate,
  textExcerpt,
} from "@/lib/calendar";
import { deleteMeetingAction } from "@/lib/actions/meetings";
import { ConfirmDeleteButton } from "@/components/confirm-delete-button";

export const metadata: Metadata = { title: "Календарь" };

export default async function CalendarPage({searchParams}:{searchParams:Promise<{year?:string;page?:string}>}) {
  const session = await requireSession();

  if (!session.campaign) {
    return <p className="text-sm text-muted">Кампания не найдена.</p>;
  }

  const db = getDb();
  const viewer = { userId: session.user.id, role: session.role };

  const {year:requestedYear,page:requestedPage}=await searchParams;
  const page=pageNumber(requestedPage);
  const year=typeof requestedYear==="string"&&/^\d{4}$/.test(requestedYear)?requestedYear:"";
  const scope=eq(meetings.campaignId,session.campaign.id);
  const yearsPromise=db.selectDistinct({year:sql<string>`left(${meetings.meetingDate}::text,4)`}).from(meetings).where(scope).orderBy(sql`left(${meetings.meetingDate}::text,4) desc`);
  const countPromise=requestCounts(session.campaign.id,session.user.id);
  const rowsPromise=timedRead("calendar.list",db
    .select({
      id: meetings.id,
      meetingDate: meetings.meetingDate,
      summary: sql<string>`left(trim(regexp_replace(${meetings.summary},'[[:space:]]+',' ','g')),181)`,
      createdBy: meetings.createdBy,
      updatedAt: meetings.updatedAt,
      authorName: users.displayName,
    })
    .from(meetings)
    .innerJoin(users, eq(users.id, meetings.createdBy))
    .where(and(scope,year && year !== "0000" ? sql`${meetings.meetingDate} between ${year+"-01-01"}::date and ${year+"-12-31"}::date` : year ? sql`false` : undefined))
    .orderBy(desc(meetings.meetingDate), desc(meetings.createdAt),desc(meetings.id)).limit(PAGE_SIZE+1).offset((page-1)*PAGE_SIZE));
  const [yearRows,counts,results]=await Promise.all([yearsPromise,countPromise,rowsPromise]);
  const years=yearRows.map(row=>row.year);
  const hasNext=results.length>PAGE_SIZE,rows=results.slice(0,PAGE_SIZE);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <ChapterLabel href="/calendar" />
          <h1 className="font-serif text-3xl font-semibold leading-tight sm:text-4xl">Календарь</h1>
          <p className="mt-1 text-sm text-muted">
            Прошедшие встречи, сюжет игр и запросы между участниками кампании.
          </p>
        </div>

        <Link
          href="/calendar/new"
          className="inline-flex items-center gap-2 min-h-11 rounded-xl bg-accent px-4 py-2.5 text-sm font-semibold text-action-ink transition hover:bg-accent/90"
        >
          <Plus className="size-4" />
          Новая встреча
        </Link>
      </div>

      <div className="grid gap-2 sm:grid-cols-2">
        <Link
          href="/calendar/requests"
          className="folio-frame folio-paper-shadow flex items-center gap-3 rounded-2xl border border-line bg-panel p-4 transition hover:border-accent/40 hover:bg-panel-2"
        >
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-line bg-panel-2 text-accent">
            <Inbox className="size-5" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="flex items-center gap-2 text-sm font-medium">
              Запросы мне
              {counts.active > 0 ? (
                <span className="rounded-full bg-accent px-2 py-0.5 text-[11px] font-semibold text-action-ink">
                  {counts.active}
                </span>
              ) : null}
            </span>
            <span className="mt-0.5 block text-xs text-muted">
              Активные запросы, адресованные вам · новых: {counts.unread}
            </span>
          </span>
          <ArrowRight className="size-4 shrink-0 text-muted" />
        </Link>

        <Link
          href="/calendar/requests/new"
          className="folio-frame folio-paper-shadow flex items-center gap-3 rounded-2xl border border-line bg-panel p-4 transition hover:border-accent/40 hover:bg-panel-2"
        >
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-line bg-panel-2 text-accent">
            <MessageSquarePlus className="size-5" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-medium">Новый запрос</span>
            <span className="mt-0.5 block text-xs text-muted">
              Игроку или мастеру по прошедшей встрече
            </span>
          </span>
          <ArrowRight className="size-4 shrink-0 text-muted" />
        </Link>
      </div>

      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="folio-section-title min-w-0 flex-1 font-serif text-2xl font-semibold sm:text-3xl">
          <FolioMark kind="moon" className="size-6 text-accent" />
          Летопись встреч
        </h2>
        <span className="text-xs tabular-nums text-muted">Записей: {rows.length}</span>
      </div>

      <FilterForm key={year} action="/calendar" className="flex items-center flex-wrap gap-2">
        <select name="year" aria-label="Год встречи" defaultValue={year} className="rounded-xl border border-line bg-panel-2 px-3 py-2"><option value="">Все годы</option>{years.map(y=><option key={y} value={y}>{y}</option>)}</select><FilterButton className="rounded-xl border border-line bg-panel-2 px-3 py-2 text-sm">Показать</FilterButton>{year&&<Link href="/calendar" className="text-sm text-accent">Сбросить</Link>}
      </FilterForm>
      {rows.length === 0 ? (
        <div className="folio-frame folio-paper-shadow rounded-2xl border border-line bg-panel p-8 text-center">
          <CalendarDays className="mx-auto size-8 text-muted" />
          <p className="mt-3 text-sm text-muted">Записей о встречах пока нет.</p>
          <Link
            href="/calendar/new"
            className="mt-3 inline-block text-sm font-medium text-accent hover:underline"
          >
            Добавить первую встречу
          </Link>
        </div>
      ) : (
        <div className="space-y-3">
          {rows.map((meeting) => {
            const manageable = canManageMeeting(viewer, meeting);
            const excerpt = textExcerpt(meeting.summary);

            return (
              <article key={meeting.id} className="click25 folio-frame folio-paper-shadow rounded-2xl border border-line bg-panel p-4 sm:p-5">
                <div className="flex items-start gap-3">
                  <MeetingDateStamp value={meeting.meetingDate} />

                  <div className="min-w-0 flex-1">
                    <Link
                      href={`/calendar/${meeting.id}`}
                      className="open25 block break-words font-serif text-xl font-semibold leading-tight transition hover:text-accent sm:text-2xl"
                    >
                      {formatMeetingDate(meeting.meetingDate)}
                    </Link>

                    <p className="mt-1 break-words text-xs text-muted">
                      {meeting.authorName}
                      <span className="mx-1.5 text-muted">·</span>
                      обновлено {formatCalendarDateTime(meeting.updatedAt)}
                    </p>

                    {excerpt ? (
                      <p className="mt-3 line-clamp-3 break-words text-sm leading-relaxed text-ink">{excerpt}</p>
                    ) : (
                      <p className="mt-2 text-sm text-muted">Сюжет пока не заполнен.</p>
                    )}
                  </div>
                </div>

                {manageable ? (
                  <div className="mt-3 flex flex-wrap justify-end gap-2 border-t border-line pt-3">
                    <Link
                      href={`/calendar/${meeting.id}/edit`}
                      title="Редактировать"
                      aria-label="Редактировать встречу"
                      className="flex size-11 items-center justify-center rounded-lg border border-line bg-panel-2 text-muted transition hover:border-accent/40 hover:text-accent"
                    >
                      <Pencil className="size-4" />
                    </Link>

                    <form action={deleteMeetingAction}><ActionProgress/>
                      <input type="hidden" name="id" value={meeting.id} />
                      <ConfirmDeleteButton
                        kind="meeting" objectName={formatMeetingDate(meeting.meetingDate)}
                        title="Удалить встречу"
                        ariaLabel="Удалить встречу"
                        className="flex size-11 items-center justify-center rounded-lg border border-line bg-panel-2 text-muted transition hover:border-danger/40 hover:text-danger-ink"
                      >
                        <Trash2 className="size-4" />
                      </ConfirmDeleteButton>
                    </form>
                  </div>
                ) : null}
              </article>
            );
          })}
        </div>
      )}
      <Pagination path="/calendar" filters={{year}} page={page} hasNext={hasNext}/>
    </div>
  );
}
