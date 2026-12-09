import type { Metadata } from "next";
import Link from "next/link";
import { and, desc, eq } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { Inbox, MessageSquarePlus, MessagesSquare } from "lucide-react";
import { getDb } from "@/db";
import { meetings, requests, users } from "@/db/schema";
import { requireSession } from "@/lib/auth";
import {
  formatCalendarDateTime,
  formatMeetingDate,
  requestVisibilityFilter,
  textExcerpt,
} from "@/lib/calendar";
import { RequestStatusBadge, RequestVisibilityBadge } from "@/components/calendar/request-badge";

export const metadata: Metadata = { title: "Запросы" };

const VIEWS = [
  { key: "inbox", label: "Мне" },
  { key: "mine", label: "Мои" },
  { key: "all", label: "Все" },
] as const;

type View = (typeof VIEWS)[number]["key"];

function isView(value: string | undefined): value is View {
  return VIEWS.some((view) => view.key === value);
}

export default async function RequestsPage({
  searchParams,
}: {
  searchParams: Promise<{ view?: string }>;
}) {
  const session = await requireSession();

  if (!session.campaign) {
    return <p className="text-sm text-zinc-400">Кампания не найдена.</p>;
  }

  const params = await searchParams;
  const view: View = isView(params.view) ? params.view : "inbox";
  const viewer = { userId: session.user.id, role: session.role };
  const db = getDb();

  const visibility = requestVisibilityFilter(viewer);
  const campaignCondition = eq(requests.campaignId, session.campaign.id);

  const [inboxCount, mineCount, allCount] = await Promise.all([
    db
      .select({ id: requests.id })
      .from(requests)
      .where(
        and(
          campaignCondition,
          visibility,
          eq(requests.assignedTo, session.user.id),
          eq(requests.status, "PENDING"),
        ),
      )
      .then((rows) => rows.length),
    db
      .select({ id: requests.id })
      .from(requests)
      .where(and(campaignCondition, visibility, eq(requests.createdBy, session.user.id)))
      .then((rows) => rows.length),
    db
      .select({ id: requests.id })
      .from(requests)
      .where(and(campaignCondition, visibility))
      .then((rows) => rows.length),
  ]);

  const counts: Record<View, number> = {
    inbox: inboxCount,
    mine: mineCount,
    all: allCount,
  };

  const conditions = [campaignCondition, visibility];

  if (view === "inbox") {
    conditions.push(eq(requests.assignedTo, session.user.id), eq(requests.status, "PENDING"));
  } else if (view === "mine") {
    conditions.push(eq(requests.createdBy, session.user.id));
  }

  const author = alias(users, "list_author");
  const assignee = alias(users, "list_assignee");

  const rows = await db
    .select({
      id: requests.id,
      title: requests.title,
      body: requests.body,
      answer: requests.answer,
      status: requests.status,
      isPublic: requests.isPublic,
      createdAt: requests.createdAt,
      authorName: author.displayName,
      assigneeName: assignee.displayName,
      meetingId: requests.meetingId,
      meetingDate: meetings.meetingDate,
    })
    .from(requests)
    .innerJoin(author, eq(author.id, requests.createdBy))
    .innerJoin(assignee, eq(assignee.id, requests.assignedTo))
    .innerJoin(meetings, eq(meetings.id, requests.meetingId))
    .where(and(...conditions))
    .orderBy(desc(requests.createdAt));

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link href="/calendar" className="text-sm text-zinc-400 transition hover:text-zinc-200">
            ← Календарь
          </Link>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight">Запросы</h1>
          <p className="mt-1 text-sm text-zinc-400">
            Запросы между участниками кампании по прошедшим встречам.
          </p>
        </div>

        <Link
          href="/calendar/requests/new"
          className="inline-flex items-center gap-2 rounded-xl bg-accent px-4 py-2 text-sm font-semibold text-action-ink transition hover:bg-accent/90"
        >
          <MessageSquarePlus className="size-4" />
          Новый запрос
        </Link>
      </div>

      <div className="flex gap-1 overflow-x-auto rounded-xl border border-line bg-panel p-1">
        {VIEWS.map((entry) => {
          const active = entry.key === view;

          return (
            <Link
              key={entry.key}
              href={`/calendar/requests?view=${entry.key}`}
              aria-current={active ? "page" : undefined}
              className={`flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-2 text-sm transition ${
                active
                  ? "bg-accent-soft font-medium text-accent"
                  : "text-zinc-400 hover:bg-panel-2 hover:text-zinc-200"
              }`}
            >
              {entry.label}
              {counts[entry.key] > 0 ? (
                <span
                  className={`rounded-full px-1.5 text-[11px] ${
                    active ? "bg-accent text-action-ink" : "bg-panel-2 text-zinc-500"
                  }`}
                >
                  {counts[entry.key]}
                </span>
              ) : null}
            </Link>
          );
        })}
      </div>

      {rows.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-line bg-panel p-8 text-center">
          <Inbox className="mx-auto size-8 text-zinc-600" />
          <p className="mt-3 text-sm text-zinc-400">
            {view === "inbox"
              ? "Активных запросов, назначенных вам, нет."
              : view === "mine"
                ? "Вы пока не создавали запросов."
                : "Доступных запросов пока нет."}
          </p>
          <Link
            href="/calendar/requests/new"
            className="mt-3 inline-block text-sm font-medium text-accent hover:underline"
          >
            Создать запрос
          </Link>
        </div>
      ) : (
        <div className="space-y-3">
          {rows.map((request) => {
            const excerpt = textExcerpt(request.body);
            const answer = textExcerpt(request.answer, 120);

            return (
              <article key={request.id} className="rounded-2xl border border-line bg-panel p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <Link
                    href={`/calendar/requests/${request.id}`}
                    className="min-w-0 flex-1 truncate font-medium transition hover:text-accent"
                  >
                    {request.title}
                  </Link>
                  <div className="flex flex-wrap gap-1.5">
                    <RequestStatusBadge status={request.status} />
                    <RequestVisibilityBadge isPublic={request.isPublic} />
                  </div>
                </div>

                <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-zinc-500">
                  <span className="inline-flex items-center gap-1">
                    <MessagesSquare className="size-3.5" />
                    {request.authorName} → {request.assigneeName}
                  </span>
                  <span aria-hidden>·</span>
                  <Link
                    href={`/calendar/${request.meetingId}`}
                    className="transition hover:text-zinc-200"
                  >
                    {formatMeetingDate(request.meetingDate)}
                  </Link>
                  <span aria-hidden>·</span>
                  <span>{formatCalendarDateTime(request.createdAt)}</span>
                </p>

                {excerpt ? (
                  <p className="mt-2 line-clamp-2 text-sm text-zinc-400">{excerpt}</p>
                ) : null}

                {request.answer ? (
                  <p className="mt-2 line-clamp-2 rounded-lg border border-emerald-500/20 bg-emerald-500/5 px-2.5 py-1.5 text-xs text-emerald-200/80">
                    Ответ: {answer}
                  </p>
                ) : null}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
