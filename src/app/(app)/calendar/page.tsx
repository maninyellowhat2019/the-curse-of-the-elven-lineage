import { ChapterLabel } from "@/components/folio";
import type { Metadata } from "next";
import Link from "next/link";
import { and, desc, eq } from "drizzle-orm";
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
  formatCalendarDateTime,
  formatMeetingDate,
  textExcerpt,
} from "@/lib/calendar";
import { deleteMeetingAction } from "@/lib/actions/meetings";
import { ConfirmDeleteButton } from "@/components/confirm-delete-button";

export const metadata: Metadata = { title: "Календарь" };

export default async function CalendarPage() {
  const session = await requireSession();

  if (!session.campaign) {
    return <p className="text-sm text-zinc-400">Кампания не найдена.</p>;
  }

  const db = getDb();
  const viewer = { userId: session.user.id, role: session.role };

  const rows = await db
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
    .where(eq(meetings.campaignId, session.campaign.id))
    .orderBy(desc(meetings.meetingDate), desc(meetings.createdAt));

  const inbox = await db
    .select({ id: requests.id })
    .from(requests)
    .where(
      and(
        eq(requests.campaignId, session.campaign.id),
        eq(requests.assignedTo, session.user.id),
        eq(requests.status, "PENDING"),
      ),
    );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <ChapterLabel href="/calendar" />
          <h1 className="font-serif text-3xl font-semibold leading-tight sm:text-4xl">Календарь</h1>
          <p className="mt-1 text-sm text-zinc-400">
            Прошедшие встречи, сюжет игр и запросы между участниками кампании.
          </p>
        </div>

        <Link
          href="/calendar/new"
          className="inline-flex items-center gap-2 rounded-xl bg-accent px-4 py-2 text-sm font-semibold text-action-ink transition hover:bg-accent/90"
        >
          <Plus className="size-4" />
          Новая встреча
        </Link>
      </div>

      <div className="grid gap-2 sm:grid-cols-2">
        <Link
          href="/calendar/requests"
          className="flex items-center gap-3 rounded-2xl border border-line bg-panel p-4 transition hover:border-accent/40 hover:bg-panel-2"
        >
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-line bg-panel-2 text-accent">
            <Inbox className="size-5" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="flex items-center gap-2 text-sm font-medium">
              Запросы мне
              {inbox.length > 0 ? (
                <span className="rounded-full bg-accent px-2 py-0.5 text-[11px] font-semibold text-action-ink">
                  {inbox.length}
                </span>
              ) : null}
            </span>
            <span className="mt-0.5 block text-xs text-zinc-500">
              Активные запросы, которые на вас повесили
            </span>
          </span>
          <ArrowRight className="size-4 shrink-0 text-zinc-500" />
        </Link>

        <Link
          href="/calendar/requests/new"
          className="flex items-center gap-3 rounded-2xl border border-line bg-panel p-4 transition hover:border-accent/40 hover:bg-panel-2"
        >
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-line bg-panel-2 text-accent">
            <MessageSquarePlus className="size-5" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-medium">Новый запрос</span>
            <span className="mt-0.5 block text-xs text-zinc-500">
              Игроку или мастеру по прошедшей встрече
            </span>
          </span>
          <ArrowRight className="size-4 shrink-0 text-zinc-500" />
        </Link>
      </div>

      {rows.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-line bg-panel p-8 text-center">
          <CalendarDays className="mx-auto size-8 text-zinc-600" />
          <p className="mt-3 text-sm text-zinc-400">Записей о встречах пока нет.</p>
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
              <article key={meeting.id} className="rounded-2xl border border-line bg-panel p-4">
                <div className="flex items-start gap-3">
                  <span className="flex size-11 shrink-0 flex-col items-center justify-center rounded-xl border border-line bg-panel-2">
                    <CalendarDays className="size-4 text-accent" />
                  </span>

                  <div className="min-w-0 flex-1">
                    <Link
                      href={`/calendar/${meeting.id}`}
                      className="block truncate font-medium transition hover:text-accent"
                    >
                      {formatMeetingDate(meeting.meetingDate)}
                    </Link>

                    <p className="mt-0.5 truncate text-xs text-zinc-500">
                      {meeting.authorName}
                      <span className="mx-1.5 text-zinc-700">·</span>
                      обновлено {formatCalendarDateTime(meeting.updatedAt)}
                    </p>

                    {excerpt ? (
                      <p className="mt-2 line-clamp-2 text-sm text-zinc-400">{excerpt}</p>
                    ) : (
                      <p className="mt-2 text-sm text-zinc-500">Сюжет пока не заполнен.</p>
                    )}
                  </div>

                  {manageable ? (
                    <div className="flex shrink-0 gap-1">
                      <Link
                        href={`/calendar/${meeting.id}/edit`}
                        title="Редактировать"
                        aria-label="Редактировать встречу"
                        className="flex size-8 items-center justify-center rounded-lg border border-line bg-panel-2 text-zinc-500 transition hover:border-accent/40 hover:text-accent"
                      >
                        <Pencil className="size-4" />
                      </Link>

                      <form action={deleteMeetingAction}>
                        <input type="hidden" name="id" value={meeting.id} />
                        <ConfirmDeleteButton
                          message="Удалить запись о встрече? Действие необратимо."
                          title="Удалить встречу"
                          ariaLabel="Удалить встречу"
                          className="flex size-8 items-center justify-center rounded-lg border border-line bg-panel-2 text-zinc-500 transition hover:border-red-500/40 hover:text-red-300"
                        >
                          <Trash2 className="size-4" />
                        </ConfirmDeleteButton>
                      </form>
                    </div>
                  ) : null}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
