import {sql} from "drizzle-orm";
import {Receipt} from "@/components/calendar/receipt";
import {ActionProgress} from "@/components/navigation-progress";
import { MeetingLinks } from "@/components/calendar/meeting-links";
import { loadMeetingLinks } from "@/lib/meeting-links";
import { ChapterLabel, FolioMark } from "@/components/folio";
import { JournalRule, MeetingDateStamp } from "@/components/folio-journal";
import type { Metadata } from "next";
import Link from "@/components/navigation-progress";
import { notFound } from "next/navigation";
import { and, desc, eq } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { MessageSquarePlus, Pencil, Trash2 } from "lucide-react";
import { getDb } from "@/db";
import { meetings, requests, users } from "@/db/schema";
import { requireSession } from "@/lib/auth";
import {
  canManageMeeting,
  formatCalendarDateTime,
  formatMeetingDate,
  requestVisibilityFilter,
} from "@/lib/calendar";
import { deleteMeetingAction } from "@/lib/actions/meetings";
import { ConfirmDeleteButton } from "@/components/confirm-delete-button";
import { RequestStatusBadge, RequestVisibilityBadge } from "@/components/calendar/request-badge";

export const metadata: Metadata = { title: "Встреча" };

export default async function MeetingPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string;saved?:string }>;
}) {
  const session = await requireSession();

  if (!session.campaign) {
    notFound();
  }

  const { id } = await params;
  const { error,saved } = await searchParams;
  const viewer = { userId: session.user.id, role: session.role };
  const db = getDb();

  const [meeting] = await db
    .select({
      id: meetings.id,
      revision: meetings.revision,
      meetingDate: meetings.meetingDate,
      summary: meetings.summary,
      createdBy: meetings.createdBy,
      updatedAt: meetings.updatedAt,
      authorName: users.displayName,
    })
    .from(meetings)
    .innerJoin(users, eq(users.id, meetings.createdBy))
    .where(and(eq(meetings.id, id), eq(meetings.campaignId, session.campaign.id)))
    .limit(1);

  if (!meeting) {
    notFound();
  }

  const requestAuthor = alias(users, "request_author");
  const assignee = alias(users, "request_assignee");

  const relatedPromise=db
    .select({
      id: requests.id,
      title: requests.title,
      answer:sql<string>`left(${requests.answer},1)`,
      reopened: requests.reopened,
      status: requests.status,
      isPublic: requests.isPublic,
      authorName: requestAuthor.displayName,
      assigneeName: assignee.displayName,
    })
    .from(requests)
    .innerJoin(requestAuthor, eq(requestAuthor.id, requests.createdBy))
    .innerJoin(assignee, eq(assignee.id, requests.assignedTo))
    .where(
      and(
        eq(requests.meetingId, meeting.id),
        eq(requests.campaignId, session.campaign.id),
        requestVisibilityFilter(viewer),
      ),
    )
    .orderBy(desc(requests.createdAt));

  const [related,linkGroups]=await Promise.all([relatedPromise,loadMeetingLinks(session.campaign.id,viewer,meeting.id)]);
  const manageable = canManageMeeting(viewer, meeting);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link href="/calendar" className="text-sm text-muted transition hover:text-ink">
          ← Календарь
        </Link>

        <div className="flex flex-wrap gap-2">
          <Link
            href={`/calendar/${meeting.id}/edit`}
            className="inline-flex items-center gap-2 min-h-11 rounded-xl border border-line bg-panel-2 px-3 py-2 text-sm text-ink transition hover:border-accent/40"
          >
            <Pencil className="size-4" />
            Редактировать
          </Link>

          {manageable ? (
            <form action={deleteMeetingAction}><ActionProgress/>
              <input type="hidden" name="id" value={meeting.id} />
              <ConfirmDeleteButton
                kind="meeting" objectName={formatMeetingDate(meeting.meetingDate)}
                className="inline-flex items-center gap-2 min-h-11 rounded-xl border border-danger/30 bg-danger/10 px-3 py-2 text-sm text-danger-ink transition hover:bg-danger/20"
              >
                <Trash2 className="size-4" />
                Удалить
              </ConfirmDeleteButton>
            </form>
          ) : null}
        </div>
      </div>

      {error === "requests" ? (
        <p
          role="alert"
          className="rounded-xl border border-accent/30 bg-accent/10 px-4 py-3 text-sm text-accent"
        >
          Нельзя удалить встречу: к ней привязаны запросы. Сначала удалите их.
        </p>
      ) : null}

      <article className="folio-frame folio-paper-shadow rounded-2xl border border-line bg-panel p-5 sm:p-8">
        <ChapterLabel href="/calendar" />
        <div className="mt-4 flex items-start gap-4">
          <MeetingDateStamp value={meeting.meetingDate} />
          <div className="min-w-0 flex-1">
            <h1 className="break-words font-serif text-3xl font-semibold leading-tight sm:text-4xl">
              {formatMeetingDate(meeting.meetingDate)}
            </h1>
            <p className="mt-2 break-words text-sm text-muted">
              {meeting.authorName}
              <span className="mx-1.5 text-muted">·</span>
              <span className="text-xs text-muted">
                Обновлено {formatCalendarDateTime(meeting.updatedAt)}
              </span>
            </p>
          </div>
        </div>

        <JournalRule kind="moon" />
        <h2 className="mb-3 font-serif text-xl font-semibold">Сюжет встречи</h2>
        {meeting.summary.trim() ? (
          <p className="folio-journal-prose whitespace-pre-wrap text-base text-ink">
            {meeting.summary}
          </p>
        ) : (
          <p className="text-sm text-muted">
            Сюжет пока не заполнен. Дополнить его может любой участник кампании.
          </p>
        )}
      </article>
      <MeetingLinks groups={linkGroups} id={meeting.id} revision={meeting.revision}/>
      <Receipt id={saved} filtered={false}/>

      <section className="folio-frame folio-paper-shadow rounded-2xl border border-line bg-panel p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex flex-wrap items-center gap-2 font-serif text-xl font-semibold text-ink">
            <FolioMark kind="moon" className="size-5 text-accent" />
            Запросы по встрече
            {related.length > 0 ? (
              <span className="rounded-full border border-line bg-panel-2 px-1.5 text-[11px] text-muted">
                {related.length}
              </span>
            ) : null}
          </h2>

          <Link
            href={`/calendar/requests/new?meeting=${meeting.id}`}
            className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-panel-2 px-2.5 py-1.5 text-xs text-ink transition hover:border-accent/40"
          >
            <MessageSquarePlus className="size-3.5" />
            Новый запрос
          </Link>
        </div>

        {related.length === 0 ? (
          <p className="mt-3 text-sm text-muted">По этой встрече запросов пока нет.</p>
        ) : (
          <div className="mt-3 space-y-2">
            {related.map((request) => (
              <div
                id={"request-"+request.id} key={request.id}
                className="click25 rounded-xl border border-line bg-panel-2 px-3 py-2.5"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <Link
                    href={`/calendar/requests/${request.id}?from=meeting`}
                    prefetch={false} className="open25 min-w-0 flex-1 break-words text-sm font-medium transition hover:text-accent"
                  >
                    {request.title}
                  </Link>
                  <div className="flex flex-wrap gap-1.5">
                    <RequestStatusBadge answered={!!request.answer} reopened={request.reopened} status={request.status} />
                    <RequestVisibilityBadge isPublic={request.isPublic} />
                  </div>
                </div>
                <p className="mt-1 truncate text-xs text-muted">
                  {request.authorName} → {request.assigneeName}
                </p>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
