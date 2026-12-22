import {ActionProgress} from "@/components/navigation-progress";
import { MarkRead } from "@/components/calendar/mark-read";
import { PendingButton } from "@/components/pending-button";
import { ChapterLabel } from "@/components/folio";
import { JournalRule } from "@/components/folio-journal";
import type { Metadata } from "next";
import Link from "@/components/navigation-progress";
import { notFound } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { CheckCircle2, MessageCircle, Trash2 } from "lucide-react";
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
import {
  reopenRequestAction,
  answerRequestAction,
  completeRequestAction,
  deleteRequestAction,
} from "@/lib/actions/requests";
import { REQUEST_ANSWER_LIMIT } from "@/lib/request-input";
import { ConfirmDeleteButton } from "@/components/confirm-delete-button";
import { RequestStatusBadge, RequestVisibilityBadge } from "@/components/calendar/request-badge";

export const metadata: Metadata = { title: "Запрос" };

export default async function RequestPage({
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
          href="/calendar/requests"
          className="text-sm text-muted transition hover:text-ink"
        >
          ← Запросы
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
            <RequestStatusBadge status={request.status} />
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
            {canRespond
              ? "Ответа пока нет. Напишите его ниже."
              : "Адресат ещё не ответил."}
          </p>
        )}

        {error === "empty" ? (
          <p
            role="alert"
            className="mt-3 rounded-xl border border-danger/30 bg-danger/10 px-3.5 py-2.5 text-sm text-danger-ink"
          >
            Введите текст ответа.
          </p>
        ) : null}

        {canRespond ? (
          <form action={answerRequestAction} className="mt-4 space-y-3"><ActionProgress/>
            <input type="hidden" name="id" value={request.id} />
            <label className="block space-y-1.5">
              <span className="text-xs font-medium uppercase tracking-wide text-muted">
                {request.answer.trim() ? "Изменить ответ" : "Написать ответ"}
              </span>
              <textarea
                name="answer"
                defaultValue={request.answer}
                rows={5}
                maxLength={REQUEST_ANSWER_LIMIT}
                placeholder="Ответ на запрос"
                className="w-full resize-y rounded-xl border border-line bg-panel-2 px-3 py-2.5 text-base leading-relaxed text-ink outline-none transition placeholder:text-muted focus:border-accent/60 focus:ring-2 focus:ring-accent/15"
              />
              <span className="block text-xs text-muted">
                До {REQUEST_ANSWER_LIMIT.toLocaleString("ru-RU")} символов. Ответ можно
                изменить позже.
              </span>
            </label>

            <PendingButton
              type="submit"
              className="w-full rounded-xl bg-accent px-4 py-2.5 text-sm font-semibold text-action-ink transition hover:bg-accent/90 sm:w-auto"
            >
              Сохранить ответ
            </PendingButton>
          </form>
        ) : null}

        {canRespond && isDone && <form action={reopenRequestAction} className="mt-4 border-t border-line pt-4"><ActionProgress/><input type="hidden" name="id" value={request.id}/><PendingButton className="rounded-xl border border-accent/40 bg-accent-soft px-3 py-2 text-sm text-accent">Вернуть в работу</PendingButton></form>}
        {canRespond && !isDone ? (
          <div className="mt-4 border-t border-line pt-4">
            <p className="text-xs text-muted">
              Когда вопрос решён, отметьте запрос выполненным — он исчезнет из раздела «Мне».
            </p>
            <form action={completeRequestAction} className="mt-2"><ActionProgress/>
              <input type="hidden" name="id" value={request.id} />
              <PendingButton
                type="submit"
                className="inline-flex items-center gap-2 rounded-xl border border-accent-2/30 bg-accent-2/10 px-3 py-2 text-sm text-patina-ink transition hover:bg-accent-2/20"
              >
                <CheckCircle2 className="size-4" />
                Отметить выполненным
              </PendingButton>
            </form>
          </div>
        ) : null}
      </section>
    </div>
  );
}
