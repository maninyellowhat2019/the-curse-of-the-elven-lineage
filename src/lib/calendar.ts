import { and, desc, eq, ne, or } from "drizzle-orm";
import { getDb } from "@/db";
import { formatMeetingDate } from "./dates";
import {
  memberships,
  meetings,
  requests,
  users,
  type GameRequest,
  type Meeting,
  type Role,
} from "@/db/schema";

type Viewer = { userId: string; role: Role };

/** Дату и удаление встречи меняет автор записи или мастер. */
export function canManageMeeting(
  viewer: Viewer,
  meeting: Pick<Meeting, "createdBy">,
): boolean {
  return viewer.role === "DM" || meeting.createdBy === viewer.userId;
}

/** Отвечает на запрос и меняет статус только адресат. */
export function canRespondRequest(
  viewer: Viewer,
  request: Pick<GameRequest, "assignedTo">,
): boolean {
  return request.assignedTo === viewer.userId;
}

/** Удалить запрос может только его создатель. */
export function canDeleteRequest(
  viewer: Viewer,
  request: Pick<GameRequest, "createdBy">,
): boolean {
  return request.createdBy === viewer.userId;
}

/**
 * Публичные запросы видны всем, личные — создателю и адресату.
 * Особых прав у мастера нет.
 */
export function requestVisibilityFilter(viewer: Viewer) {
  return or(
    eq(requests.isPublic, true),
    eq(requests.createdBy, viewer.userId),
    eq(requests.assignedTo, viewer.userId),
  );
}

/** Участники кампании, кому можно адресовать запрос: все, кроме себя. */
export async function loadAssigneeOptions(campaignId: string, viewerId: string) {
  return getDb()
    .select({ id: users.id, name: users.displayName, role: memberships.role })
    .from(memberships)
    .innerJoin(users, eq(users.id, memberships.userId))
    .where(and(eq(memberships.campaignId, campaignId), ne(users.id, viewerId)))
    .orderBy(users.displayName);
}

/** Прошедшие встречи для выбора в форме запроса. */
export async function loadMeetingOptions(campaignId: string) {
  const rows = await getDb()
    .select({ id: meetings.id, meetingDate: meetings.meetingDate })
    .from(meetings)
    .where(eq(meetings.campaignId, campaignId))
    .orderBy(desc(meetings.meetingDate));

  return rows.map((row) => ({
    id: row.id,
    label: formatMeetingDate(row.meetingDate),
  }));
}

export {
  formatCalendarDateTime,
  formatMeetingDate,
  isIsoDate,
  textExcerpt,
  todayIsoDate,
} from "./dates";

/** Notifications only for the two participants, including new answers/status changes. */
export function unreadRequestFilter(userId:string) {
 return or(and(eq(requests.assignedTo,userId),eq(requests.assigneeUnread,true)),and(eq(requests.createdBy,userId),eq(requests.authorUnread,true)));
}
export async function requestCounts(campaignId:string,userId:string) {
 const db=getDb(),scope=eq(requests.campaignId,campaignId);
 const [active,unread]=await Promise.all([
 db.select({id:requests.id}).from(requests).where(and(scope,eq(requests.assignedTo,userId),eq(requests.status,"PENDING"))),
 db.select({id:requests.id}).from(requests).where(and(scope,unreadRequestFilter(userId)))
 ]);
 return {active:active.length,unread:unread.length};
}
