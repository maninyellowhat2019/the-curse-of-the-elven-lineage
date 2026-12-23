import {cache} from "react";
import { and, desc, eq, ne, or, sql } from "drizzle-orm";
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
    .orderBy(desc(meetings.meetingDate),meetings.createdAt,meetings.id);

  const totals=new Map<string,number>(),seen=new Map<string,number>();
  for(const row of rows)totals.set(row.meetingDate,(totals.get(row.meetingDate)??0)+1);
  return rows.map(({id,meetingDate})=>{
    const index=(seen.get(meetingDate)??0)+1;
    seen.set(meetingDate,index);
    return {id,label:formatMeetingDate(meetingDate)+((totals.get(meetingDate)??0)>1?" · игра "+index:"")};
  });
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
export const requestCounts=cache(async function requestCounts(campaignId:string,userId:string) {
 const [row]=await getDb().select({
  active:sql<number>`count(*) filter(where ${requests.assignedTo}=${userId} and ${requests.status}='PENDING' and (${requests.reopened} or ${requests.answer}=''))::int`,
  unread:sql<number>`count(*) filter(where ${unreadRequestFilter(userId)})::int`
 }).from(requests).where(eq(requests.campaignId,campaignId));
 return {active:row?.active??0,unread:row?.unread??0};
});
