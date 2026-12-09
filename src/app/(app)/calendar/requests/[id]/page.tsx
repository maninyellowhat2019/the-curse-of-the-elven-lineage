import type { Metadata } from "next";
import Link from "next/link";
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
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          href="/calendar/requests"
          className="text-sm text-zinc-400 transition hover:text-zinc-200"
        >
          ← Запросы
        </Link>

        {canDelete ? (
          <form action={deleteRequestAction}>
            <input type="hidden" name="id" value={request.id} />
            <ConfirmDeleteButton
              message="Удалить запрос? Действие необратимо."
              className="inline-flex items-center gap-2 rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-300 transition hover:bg-red-500/20"
            >
              <Trash2 className="size-4" />
              Удалить
            </ConfirmDeleteButton>
          </form>
        ) : null}
      </div>

      <article className="rounded-2xl border border-line bg-panel p-4 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <h1 className="min-w-0 flex-1 text-2xl font-semibold tracking-tight">
            {request.title}
          </h1>
          <div className="flex flex-wrap gap-1.5">
            <RequestStatusBadge status={request.status} />
            <RequestVisibilityBadge isPublic={request.isPublic} />
          </div>
        </div>

        <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-zinc-400">
          <span className="inline-flex items-center gap-1">
            {request.authorName} → {request.assigneeName}
          </span>
          <span aria-hidden className="text-zinc-700">
            ·
          </span>
          <span className="text-xs text-zinc-500">
            Создан {formatCalendarDateTime(request.createdAt)}
          </span>
        </p>

        <p className="mt-3 text-sm">
          <Link
            href={`/calendar/${request.meetingId}`}
            className="text-zinc-400 transition hover:text-accent"
          >
            Встреча: {formatMeetingDate(request.meetingDate)}
          </Link>
        </p>

        <div className="mt-5 border-t border-line pt-4">
          {request.body.trim() ? (
            <p className="whitespace-pre-line text-sm leading-relaxed text-zinc-300">
              {request.body}
            </p>
          ) : (
            <p className="text-sm text-zinc-500">Текст запроса не заполнен.</p>
          )}
        </div>
      </article>

      <section className="rounded-2xl border border-line bg-panel p-4 sm:p-5">
        <h2 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wide text-zinc-400">
          <MessageCircle className="size-4" />
          Ответ адресата
        </h2>

        {request.answer.trim() ? (
          <div className="mt-3 rounded-xl border border-line bg-panel-2 p-3">
            <p className="whitespace-pre-line text-sm leading-relaxed text-zinc-200">
              {request.answer}
            </p>
            <p className="mt-2 text-xs text-zinc-500">
              {request.assigneeName}
              {request.answeredAt ? ` · ${formatCalendarDateTime(request.answeredAt)}` : ""}
            </p>
          </div>
        ) : (
          <p className="mt-3 text-sm text-zinc-500">
            {canRespond
              ? "Ответа пока нет. Напишите его ниже."
              : "Адресат ещё не ответил."}
          </p>
        )}

        {error === "empty" ? (
          <p
            role="alert"
            className="mt-3 rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-sm text-red-300"
          >
            Введите текст ответа.
          </p>
        ) : null}

        {canRespond ? (
          <form action={answerRequestAction} className="mt-4 space-y-3">
            <input type="hidden" name="id" value={request.id} />
            <label className="block space-y-1.5">
              <span className="text-xs font-medium uppercase tracking-wide text-zinc-400">
                {request.answer.trim() ? "Изменить ответ" : "Написать ответ"}
              </span>
              <textarea
                name="answer"
                defaultValue={request.answer}
                rows={5}
                maxLength={REQUEST_ANSWER_LIMIT}
                placeholder="Ответ на запрос"
                className="w-full resize-y rounded-xl border border-line bg-panel-2 px-3 py-2 text-sm leading-relaxed text-zinc-100 outline-none transition placeholder:text-zinc-600 focus:border-accent/60 focus:ring-2 focus:ring-accent/15"
              />
              <span className="block text-xs text-zinc-500">
                До {REQUEST_ANSWER_LIMIT.toLocaleString("ru-RU")} символов. Ответ можно
                изменить позже.
              </span>
            </label>

            <button
              type="submit"
              className="w-full rounded-xl bg-accent px-4 py-2.5 text-sm font-semibold text-action-ink transition hover:bg-accent/90 sm:w-auto"
            >
              Сохранить ответ
            </button>
          </form>
        ) : null}

        {canRespond && !isDone ? (
          <div className="mt-4 border-t border-line pt-4">
            <p className="text-xs text-zinc-500">
              Когда вопрос решён, отметьте запрос выполненным — он исчезнет из раздела «Мне».
            </p>
            <form action={completeRequestAction} className="mt-2">
              <input type="hidden" name="id" value={request.id} />
              <button
                type="submit"
                className="inline-flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-300 transition hover:bg-emerald-500/20"
              >
                <CheckCircle2 className="size-4" />
                Отметить выполненным
              </button>
            </form>
          </div>
        ) : null}
      </section>
    </div>
  );
}
