import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { and, desc, eq } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { MessagesSquare, MessageSquarePlus, Pencil, Trash2 } from "lucide-react";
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
  searchParams: Promise<{ error?: string }>;
}) {
  const session = await requireSession();

  if (!session.campaign) {
    notFound();
  }

  const { id } = await params;
  const { error } = await searchParams;
  const viewer = { userId: session.user.id, role: session.role };
  const db = getDb();

  const [meeting] = await db
    .select({
      id: meetings.id,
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

  const related = await db
    .select({
      id: requests.id,
      title: requests.title,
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

  const manageable = canManageMeeting(viewer, meeting);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link href="/calendar" className="text-sm text-zinc-400 transition hover:text-zinc-200">
          ← Календарь
        </Link>

        <div className="flex flex-wrap gap-2">
          <Link
            href={`/calendar/${meeting.id}/edit`}
            className="inline-flex items-center gap-2 rounded-xl border border-line bg-panel-2 px-3 py-2 text-sm text-zinc-300 transition hover:border-accent/40"
          >
            <Pencil className="size-4" />
            Редактировать
          </Link>

          {manageable ? (
            <form action={deleteMeetingAction}>
              <input type="hidden" name="id" value={meeting.id} />
              <ConfirmDeleteButton
                message="Удалить запись о встрече? Действие необратимо."
                className="inline-flex items-center gap-2 rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-300 transition hover:bg-red-500/20"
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
          className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-200"
        >
          Нельзя удалить встречу: к ней привязаны запросы. Сначала удалите их.
        </p>
      ) : null}

      <article className="rounded-2xl border border-line bg-panel p-4 sm:p-6">
        <h1 className="text-2xl font-semibold tracking-tight">
          {formatMeetingDate(meeting.meetingDate)}
        </h1>

        <p className="mt-2 text-sm text-zinc-400">
          {meeting.authorName}
          <span className="mx-1.5 text-zinc-700">·</span>
          <span className="text-xs text-zinc-500">
            Обновлено {formatCalendarDateTime(meeting.updatedAt)}
          </span>
        </p>

        {meeting.summary.trim() ? (
          <p className="mt-5 whitespace-pre-line text-sm leading-relaxed text-zinc-300">
            {meeting.summary}
          </p>
        ) : (
          <p className="mt-5 text-sm text-zinc-500">
            Сюжет пока не заполнен. Дополнить его может любой участник кампании.
          </p>
        )}
      </article>

      <section className="rounded-2xl border border-line bg-panel p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wide text-zinc-400">
            <MessagesSquare className="size-4" />
            Запросы по встрече
            {related.length > 0 ? (
              <span className="rounded-full border border-line bg-panel-2 px-1.5 text-[11px] text-zinc-400">
                {related.length}
              </span>
            ) : null}
          </h2>

          <Link
            href={`/calendar/requests/new?meeting=${meeting.id}`}
            className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-panel-2 px-2.5 py-1.5 text-xs text-zinc-300 transition hover:border-accent/40"
          >
            <MessageSquarePlus className="size-3.5" />
            Новый запрос
          </Link>
        </div>

        {related.length === 0 ? (
          <p className="mt-3 text-sm text-zinc-500">По этой встрече запросов пока нет.</p>
        ) : (
          <div className="mt-3 space-y-2">
            {related.map((request) => (
              <div
                key={request.id}
                className="rounded-xl border border-line bg-panel-2/60 px-3 py-2.5"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <Link
                    href={`/calendar/requests/${request.id}`}
                    className="min-w-0 flex-1 truncate text-sm font-medium transition hover:text-accent"
                  >
                    {request.title}
                  </Link>
                  <div className="flex flex-wrap gap-1.5">
                    <RequestStatusBadge status={request.status} />
                    <RequestVisibilityBadge isPublic={request.isPublic} />
                  </div>
                </div>
                <p className="mt-1 truncate text-xs text-zinc-500">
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
