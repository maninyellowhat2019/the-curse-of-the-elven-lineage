import { and, asc, desc, eq, ilike, lte, sql, type SQL, type SQLWrapper } from "drizzle-orm";
import type { AnyPgColumn, PgSelectBuilder } from "drizzle-orm/pg-core";
import { redirect } from "next/navigation";
import { getDb } from "@/db";
import {
  characters as c, meetings, notes, noteFavorites, requests as r, users,
  worldArticles, type Role,
} from "@/db/schema";
import { sessionSource } from "./auth";
import { cardName, cardColumns, published } from "./card";
import { todayIsoDate } from "./dates";
import { visibleNotesFilter } from "./notes";
import { PAGE_SIZE } from "./pagination";
import { timedRead } from "./performance";
import { playColumns } from "./play-read";
import { worldVisibilityFilter } from "./world";

// Each small, ordered list has its own LIMIT. Joining the lists directly would
// multiply rows. Keep the field names from the flat Drizzle selection, including
// expressions and camelCase keys. JSON dates arrive as strings.
type JsonRow<T> = { [K in keyof T]: T[K] extends Date ? string : T[K] };
function rows<F extends Record<string, AnyPgColumn | SQL>, T>(
  fields: F,
  build: (select: PgSelectBuilder<F>) => SQLWrapper & PromiseLike<T[]>,
) {
  const query = build(getDb().select(fields));
  const names = sql.join(Object.keys(fields).map(name => sql.identifier(name)), sql`, `);
  return sql`(select coalesce(jsonb_agg(entry), '[]'::jsonb)::text
    from (${query}) as entry(${names}))`.mapWith((value: string): JsonRow<T>[] => JSON.parse(value));
}

// A resource edit must not invalidate the portrait. Never return the storage
// reference itself or a version for a portrait the viewer cannot see.
const version = sql<string>`hashtextextended(${c.portraitUrl}, hashtext(${c.id}::text))::text`;
const heroPortrait = sql<string>`case when ${c.portraitUrl} <> '' then ${version} else '' end`;
const publicPortrait = sql<string>`case when ${cardColumns.portrait} then ${version} else '' end`;

export async function readDashboard() {
  const viewer = await sessionSource();
  if (!viewer) redirect("/login");
  const userId = sql<string>`${viewer.userId}`;
  const role = sql<Role>`${viewer.role}`;
  const hero = { ...playColumns, name: c.name, race: c.race, charClass: c.charClass,
    abilities: c.abilities, skillProfs: c.skillProfs, hitDice: c.hitDice, darkvision: c.darkvision,
    active: c.isActive, portrait: heroPortrait };

  const [data] = await timedRead("game.dashboard", getDb().select({
    campaignId: viewer.campaignId,
    roster: rows(hero, q => q.from(c)
      .where(and(eq(c.campaignId, viewer.campaignId), eq(c.ownerId, viewer.userId), eq(c.kind, "PC")))
      .orderBy(desc(c.isActive), desc(c.updatedAt)).limit(1)),
    meetings: rows({ id: meetings.id, date: meetings.meetingDate }, q => q.from(meetings)
      .where(and(eq(meetings.campaignId, viewer.campaignId), lte(meetings.meetingDate, todayIsoDate())))
      .orderBy(desc(meetings.meetingDate), desc(meetings.createdAt)).limit(1)),
    replies: rows({id:r.id,title:r.title,answer:r.answer,status:r.status,reopened:r.reopened,
      author:users.displayName},q=>q.from(r).innerJoin(users,eq(users.id,r.assignedTo))
      .where(and(eq(r.campaignId,viewer.campaignId),eq(r.createdBy,viewer.userId),eq(r.authorUnread,true)))
      .orderBy(desc(r.updatedAt),desc(r.id)).limit(3)),
    inbox: rows({ id: r.id, title: r.title, reopened: r.reopened }, q => q.from(r)
      .where(and(eq(r.campaignId, viewer.campaignId), eq(r.assignedTo, viewer.userId),
        eq(r.status, "PENDING"), sql`(${r.answer}='' or ${r.reopened})`))
      .orderBy(desc(r.assigneeUnread),desc(r.updatedAt),desc(r.id)).limit(3)),
    favorites: rows({ id: notes.id, title: notes.title }, q => q.from(noteFavorites)
      .innerJoin(notes, eq(notes.id, noteFavorites.noteId))
      .where(and(eq(noteFavorites.userId, viewer.userId), eq(notes.campaignId, viewer.campaignId),
        visibleNotesFilter({ userId }))).orderBy(desc(notes.updatedAt)).limit(5)),
    recent: rows({ id: worldArticles.id, title: worldArticles.title, type: worldArticles.type,
      updated: worldArticles.updatedAt }, q => q.from(worldArticles)
      .where(and(eq(worldArticles.campaignId, viewer.campaignId), worldVisibilityFilter({ userId, role })))
      .orderBy(desc(worldArticles.updatedAt), desc(worldArticles.id)).limit(5)),
  }).from(viewer));
  if (!data) redirect("/login");
  return data;
}

export async function readCatalog(npc: boolean, page: number, search: string) {
  const viewer = await sessionSource();
  if (!viewer) redirect("/login");
  const scope = and(eq(c.campaignId, viewer.campaignId), published());
  const counts = getDb().select({
    pc: sql<number>`count(*) filter(where ${c.kind}='PC')::int`.as("pc"),
    npc: sql<number>`count(*) filter(where ${c.kind}='NPC')::int`.as("npc"),
  }).from(c).where(scope).as("counts");
  const [data] = await timedRead("characters.catalog", getDb().select({
    campaignId: viewer.campaignId,
    pc: counts.pc,
    npc: counts.npc,
    rows: rows({ id: c.id, name: cardName, charClass: cardColumns.charClass, race: cardColumns.race,
      level: cardColumns.level, shareSheet:c.shareSheet, portrait: publicPortrait, owner: users.displayName,
      publicBio: sql<string>`left(${c.publicBio},150)` },
      q => q.from(c).innerJoin(users, eq(users.id, c.ownerId))
        .where(and(scope, eq(c.kind, npc ? "NPC" : "PC"),
          search ? ilike(cardName, "%" + search.replace(/[\\%_]/g, "\\$&") + "%") : undefined))
        .orderBy(asc(cardName), asc(c.id)).limit(PAGE_SIZE + 1).offset((page - 1) * PAGE_SIZE)),
  }).from(viewer).crossJoinLateral(counts));
  if (!data) redirect("/login");
  return data;
}
