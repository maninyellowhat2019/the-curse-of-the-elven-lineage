import {ActionProgress} from "@/components/navigation-progress";
import { MarkRead } from "@/components/calendar/mark-read";
import { ChapterLabel } from "@/components/folio";
import { JournalRule } from "@/components/folio-journal";
import type { Metadata } from "next";
import Link from "@/components/navigation-progress";
import { notFound } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { MessageCircle, Trash2 } from "lucide-react";
import { getDb } from "@/db";
import { meetings, requests, users } from "@/db/schema";
import { requireSession } from "@/lib/auth";
import {
  canDeleteRequest,
  canRespondRequest,
  formatCalendarDateTime,
  formatMeetingDate,
  requestVisibilityFilter,
} from "@/lib/calendar";
import {Reply} from "@/components/calendar/reply";
import {returnPath} from "@/lib/request-route";
import {pageNumber} from "@/lib/pagination";
import {isWorldId} from "@/lib/world-meta";
import {deleteRequestAction} from "@/lib/actions/requests";
import { ConfirmDeleteButton } from "@/components/confirm-delete-button";
import { RequestStatusBadge, RequestVisibilityBadge } from "@/components/calendar/request-badge";

export const metadata: Metadata = { title: "Запрос" };

export default async function RequestPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ from?: string;page?:string }>;
}) {
  const session = await requireSession();

  if (!session.campaign) {
    notFound();
  }

  const { id } = await params;
  if(!isWorldId(id))notFound();
  const opts=await searchParams,page=pageNumber(opts.page);
  const from=typeof opts.from==="string"?opts.from:"inbox";
  const viewer = { userId: session.user.id, role: session.role };

  const author = alias(users, "request_author");
  const assignee = alias(users, "request_assignee");

  const [request] = await getDb()
    .select({
      id: requests.id,
      revision: requests.revision,
      assigneeUnread: requests.assigneeUnread,
      authorUnread: requests.authorUnread,
      title: requests.title,
      body: requests.body,
      answer: requests.answer,
      reopened: requests.reopened,
      status: requests.status,
      isPublic: requests.isPublic,
      createdBy: requests.createdBy,
      assignedTo: requests.assignedTo,
      createdAt: requests.createdAt,
      updatedAt: requests.updatedAt,
      answeredAt: requests.answeredAt,
      authorName: author.displayName,
      assigneeName: assignee.displayName,
      meetingId: requests.meetingId,
      meetingDate: meetings.meetingDate,
    })
    .from(requests)
    .innerJoin(author, eq(author.id, requests.createdBy))
    .innerJoin(assignee, eq(assignee.id, requests.assignedTo))
    .innerJoin(meetings, eq(meetings.id, requests.meetingId))
    .where(
      and(
        eq(requests.id, id),
        eq(requests.campaignId, session.campaign.id),
        requestVisibilityFilter(viewer),
      ),
    )
    .limit(1);

  if (!request) {
    notFound();
  }

  const canRespond = canRespondRequest(viewer, request);
  const canDelete = canDeleteRequest(viewer, request);
  const isDone = request.status === "DONE";

  return (
    <div className="space-y-4">
      {((request.assignedTo===session.user.id&&request.assigneeUnread)||(request.createdBy===session.user.id&&request.authorUnread))&&<MarkRead id={request.id} revision={request.revision}/>}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          href={returnPath(from,page,request.meetingId)}
          className="text-sm text-muted transition hover:text-ink"
        >
          ← {from==="home"?"Моя игра":from==="meeting"?"К встрече":"Запросы"}
        </Link>

        {canDelete ? (
          <form action={deleteRequestAction}><ActionProgress/>
            <input type="hidden" name="id" value={request.id} />
            <ConfirmDeleteButton
              message="Удалить запрос? Действие необратимо."
              className="inline-flex items-center gap-2 min-h-11 rounded-xl border border-danger/30 bg-danger/10 px-3 py-2 text-sm text-danger-ink transition hover:bg-danger/20"
            >
              <Trash2 className="size-4" />
              Удалить
            </ConfirmDeleteButton>
          </form>
        ) : null}
      </div>

      <article className="folio-frame folio-paper-shadow rounded-2xl border border-line bg-panel p-5 sm:p-8">
        <ChapterLabel href="/calendar" />
        <div className="flex flex-wrap items-start justify-between gap-2">
          <h1 className="min-w-0 flex-1 break-words font-serif text-3xl font-semibold leading-tight sm:text-4xl">
            {request.title}
          </h1>
          <div className="flex flex-wrap gap-1.5">
            <RequestStatusBadge answered={!!request.answer} reopened={request.reopened} status={request.status} />
            <RequestVisibilityBadge isPublic={request.isPublic} />
          </div>
        </div>

        <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted">
          <span className="inline-flex items-center gap-1">
            {request.authorName} → {request.assigneeName}
          </span>
          <span aria-hidden className="text-muted">
            ·
          </span>
          <span className="text-xs text-muted">
            Создан {formatCalendarDateTime(request.createdAt)}
          </span>
        </p>

        <p className="mt-3 text-sm">
          <Link
            href={`/calendar/${request.meetingId}`}
            className="text-muted transition hover:text-accent"
          >
            Встреча: {formatMeetingDate(request.meetingDate)}
          </Link>
        </p>

        <JournalRule kind="moon" />
        <div>
          {request.body.trim() ? (
            <p className="folio-journal-prose whitespace-pre-wrap text-base text-ink">
              {request.body}
            </p>
          ) : (
            <p className="text-sm text-muted">Текст запроса не заполнен.</p>
          )}
        </div>
      </article>

      <section className="folio-frame folio-paper-shadow rounded-2xl border border-line bg-panel p-4 sm:p-6">
        <h2 className="flex items-center gap-2 font-serif text-2xl font-semibold text-ink">
          <MessageCircle className="size-4" />
          Ответ адресата
        </h2>

        {request.answer.trim() ? (
          <div className="mt-3 rounded-xl border border-line bg-panel-2 p-3">
            <p className="folio-journal-prose whitespace-pre-wrap text-base text-ink">
              {request.answer}
            </p>
            <p className="mt-2 text-xs text-muted">
              {request.assigneeName}
              {request.answeredAt ? ` · ${formatCalendarDateTime(request.answeredAt)}` : ""}
            </p>
          </div>
        ) : (
          <p className="mt-3 text-sm text-muted">
            {canRespond && !isDone
              ? "Ответа пока нет. Напишите его ниже."
              : "Адресат ещё не ответил."}
          </p>
        )}

        {canRespond&&<Reply key={request.id} id={request.id} revision={request.revision} answer={request.answer} done={isDone} from={from} page={page}/>}
      </section>
    </div>
  );
}
