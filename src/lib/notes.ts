import { asc, eq, or, type SQL } from "drizzle-orm";
import { getDb } from "@/db";
import { memberships, notes, users, type Note, type Role } from "@/db/schema";

type Viewer = { userId: string; role: Role };

/** Менять заметку может только её создатель. */
export function canEditNote(viewer: Viewer, note: Pick<Note, "createdBy">): boolean {
  return note.createdBy === viewer.userId;
}

/** Публичные заметки кампании и собственные личные — всё, что доступно пользователю. */
export function visibleNotesFilter(viewer: Viewer | { userId: SQL<string> }) {
  return or(eq(notes.isPublic, true), eq(notes.createdBy, viewer.userId));
}

/** Участники кампании для фильтра по автору (пользователи, не персонажи). */
export async function loadNoteAuthors(campaignId: string) {
  return getDb()
    .select({ id: users.id, name: users.displayName, role: memberships.role })
    .from(memberships)
    .innerJoin(users, eq(users.id, memberships.userId))
    .where(eq(memberships.campaignId, campaignId))
    .orderBy(asc(users.displayName));
}

export function noteExcerpt(body: string, max = 180): string {
  const text = body.replace(/\s+/g, " ").trim();

  return text.length > max ? `${text.slice(0, max).trimEnd()}…` : text;
}

const dateFormatter = new Intl.DateTimeFormat("ru-RU", {
  day: "numeric",
  month: "short",
  year: "numeric",
});

const dateTimeFormatter = new Intl.DateTimeFormat("ru-RU", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

export function formatNoteDate(value: Date): string {
  return dateFormatter.format(value);
}

export function formatNoteDateTime(value: Date): string {
  return dateTimeFormatter.format(value);
}
