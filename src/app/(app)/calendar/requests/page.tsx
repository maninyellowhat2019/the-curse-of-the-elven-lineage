import {Receipt} from "@/components/calendar/receipt";
import {timedRead} from "@/lib/performance";
import {Pagination} from "@/components/pagination";
import {PAGE_SIZE,pageNumber} from "@/lib/pagination";
import { ChapterLabel, FolioMark } from "@/components/folio";
import type { Metadata } from "next";
import Link from "@/components/navigation-progress";
import { and, desc, eq, sql } from "drizzle-orm";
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
  unreadRequestFilter,
} from "@/lib/calendar";
import { RequestStatusBadge, RequestVisibilityBadge } from "@/components/calendar/request-badge";

export const metadata: Metadata = { title: "Запросы" };

const VIEWS = [
  { key: "inbox", label: "Входящие" },
  { key: "mine", label: "Отправленные" },
  { key: "all", label: "Общие" },
  { key: "unread", label: "Непрочитанные" },
] as const;

type View = (typeof VIEWS)[number]["key"];

function isView(value: string | undefined): value is View {
  return VIEWS.some((view) => view.key === value);
}

export default async function RequestsPage({
  searchParams,
}: {
  searchParams: Promise<{ view?: string;page?:string;saved?:string }>;
}) {
  const session = await requireSession();

  if (!session.campaign) {
    return <p className="text-sm text-muted">Кампания не найдена.</p>;
  }

  const params = await searchParams;
  const page=pageNumber(params.page);
  const view: View = isView(params.view) ? params.view : "inbox";
  const viewer = { userId: session.user.id, role: session.role };
  const db = getDb();

  const visibility = requestVisibilityFilter(viewer);
  const campaignCondition = eq(requests.campaignId, session.campaign.id);

  const countsPromise=db.select({
    inbox:sql<number>`count(*) filter(where ${requests.assignedTo}=${viewer.userId})::int`,
    mine:sql<number>`count(*) filter(where ${requests.createdBy}=${viewer.userId})::int`,
    all:sql<number>`count(*) filter(where ${requests.isPublic})::int`,
    unread:sql<number>`count(*) filter(where ${unreadRequestFilter(viewer.userId)})::int`
  }).from(requests).where(and(campaignCondition,visibility));

  const conditions = [campaignCondition, visibility];

  if(view==="all") conditions.push(eq(requests.isPublic,true));
  if (view === "inbox") {
    conditions.push(eq(requests.assignedTo, session.user.id));
  } else if(view==="unread"){
    conditions.push(unreadRequestFilter(session.user.id));
  } else if (view === "mine") {
    conditions.push(eq(requests.createdBy, session.user.id));
  }

  const author = alias(users, "list_author");
  const assignee = alias(users, "list_assignee");

  const rowsPromise=timedRead("calendar/requests.list",db
    .select({
      id: requests.id,
      assigneeUnread:requests.assigneeUnread,
      authorUnread:requests.authorUnread,
      createdBy:requests.createdBy,
      assignedTo:requests.assignedTo,
      title: requests.title,
      body:sql<string>`left(trim(regexp_replace(${requests.body},'[[:space:]]+',' ','g')),181)`,
      answer:sql<string>`left(trim(regexp_replace(${requests.answer},'[[:space:]]+',' ','g')),121)`,
      reopened: requests.reopened,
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
    .orderBy(desc(requests.updatedAt),desc(requests.id)).limit(PAGE_SIZE+1).offset((page-1)*PAGE_SIZE));
  const [[countRow],results]=await Promise.all([countsPromise,rowsPromise]);
  const counts:Record<View,number>=countRow??{inbox:0,mine:0,all:0,unread:0};
  const hasNext=results.length>PAGE_SIZE,rows=results.slice(0,PAGE_SIZE);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link href="/calendar" className="text-sm text-muted transition hover:text-ink">
            ← Календарь
          </Link>
          <div className="mt-4"><ChapterLabel href="/calendar" /></div>
          <h1 className="mt-2 break-words font-serif text-3xl font-semibold leading-tight sm:text-4xl">Запросы</h1>
          <p className="mt-1 text-sm text-muted">
            Запросы между участниками кампании по прошедшим встречам.
          </p>
        </div>

        <Link
          href="/calendar/requests/new"
          className="inline-flex items-center gap-2 min-h-11 rounded-xl bg-accent px-4 py-2.5 text-sm font-semibold text-action-ink transition hover:bg-accent/90"
        >
          <MessageSquarePlus className="size-4" />
          Новый запрос
        </Link>
      </div>

      <div className="grid grid-cols-2 gap-1 rounded-xl border border-line bg-panel p-1 md:grid-cols-4">
        {VIEWS.map((entry) => {
          const active = entry.key === view;

          return (
            <Link
              key={entry.key}
              href={`/calendar/requests?view=${entry.key}`}
              aria-current={active ? "page" : undefined}
              className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg px-1 py-3 text-xs sm:text-sm transition ${
                active
                  ? "bg-accent-soft font-medium text-accent"
                  : "text-muted hover:bg-panel-2 hover:text-ink"
              }`}
            >
              {entry.label}
              {counts[entry.key] > 0 ? (
                <span
                  className={`rounded-full px-1.5 text-[11px] ${
                    active ? "bg-accent text-action-ink" : "bg-panel-2 text-muted"
                  }`}
                >
                  {counts[entry.key]}
                </span>
              ) : null}
            </Link>
          );
        })}
      </div>

      <h2 className="folio-section-title font-serif text-2xl font-semibold">
        <FolioMark kind="moon" className="size-5 text-accent" />
        Переписка участников
      </h2>
      <Receipt id={params.saved} filtered={view==="unread"}/>
      {rows.length === 0 ? (
        <div className="folio-frame folio-paper-shadow rounded-2xl border border-line bg-panel p-8 text-center">
          <Inbox className="mx-auto size-8 text-muted" />
          <p className="mt-3 text-sm text-muted">
            {view==="unread" ? "Непросмотренных запросов нет." : view === "inbox"
              ? "Входящих запросов нет."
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
            const unread=(request.assignedTo===session.user.id&&request.assigneeUnread)||(request.createdBy===session.user.id&&request.authorUnread);
            const excerpt = textExcerpt(request.body);
            const answer = textExcerpt(request.answer, 120);

            return (
              <article id={"request-"+request.id} key={request.id} className="click25 folio-frame folio-paper-shadow rounded-2xl border border-line bg-panel p-4 sm:p-5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <Link
                    prefetch={false} href={`/calendar/requests/${request.id}?from=${view}&page=${page}`}
                    className="open25 min-w-0 flex-1 break-words font-serif text-xl font-semibold transition hover:text-accent"
                  >
                    {request.title}
                  </Link>
                  <div className="flex flex-wrap gap-1.5">
                    {unread&&<span className="rounded-full bg-accent px-2 py-1 text-[11px] text-action-ink">Новое</span>}
                    <RequestStatusBadge answered={!!request.answer} reopened={request.reopened} status={request.status} />
                    <RequestVisibilityBadge isPublic={request.isPublic} />
                  </div>
                </div>

                <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
                  <span className="inline-flex items-center gap-1">
                    <MessagesSquare className="size-3.5" />
                    {request.authorName} → {request.assigneeName}
                  </span>
                  <span aria-hidden>·</span>
                  <Link
                    href={`/calendar/${request.meetingId}`}
                    className="transition hover:text-ink"
                  >
                    {formatMeetingDate(request.meetingDate)}
                  </Link>
                  <span aria-hidden>·</span>
                  <span>{formatCalendarDateTime(request.createdAt)}</span>
                </p>

                {excerpt ? (
                  <p className="mt-3 line-clamp-3 break-words text-sm leading-relaxed text-ink">{excerpt}</p>
                ) : null}

                {request.answer ? (
                  <p className="mt-2 line-clamp-2 rounded-lg border border-accent-2/20 bg-accent-2/5 px-2.5 py-1.5 text-xs text-patina-ink">
                    Ответ: {answer}
                  </p>
                ) : null}
              </article>
            );
          })}
        </div>
      )}
      <Pagination path="/calendar/requests" filters={{view}} page={page} hasNext={hasNext}/>
    </div>
  );
}
