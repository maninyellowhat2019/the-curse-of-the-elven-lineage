import { and, eq, or, sql, type SQL } from "drizzle-orm";
import { characters as c } from "@/db/schema";
import type { OpenField } from "./resources";

// Every shared surface uses the same name, including search and sort keys.
export const cardName = sql<string>`coalesce(nullif(${c.publicName}, ''), ${c.name})`;
export const published = () => and(eq(c.isHidden,false),eq(c.draftStep,0));
export const shows = (key:OpenField) => sql<boolean>`${c.openFields} @> ${JSON.stringify([key])}::jsonb`;
export const itemOwnerVisible = (userId:string) => or(eq(c.ownerId,userId),and(published(),shows("items")));
export const portraitVisible = (userId:string | SQL<string>) => or(eq(c.ownerId,userId),and(published(),shows("portrait")));
const text = (key:"race"|"charClass"|"age") => sql<string>`case when ${shows(key)} then ${c[key]} else '' end`;

// Intentionally no sheet columns, private identity, internal image path or notes.
export const cardColumns = {
  id:c.id, kind:c.kind, name:cardName, publicBio:c.publicBio,
  race:text("race"), charClass:text("charClass"), age:text("age"),
  level:sql<number|null>`case when ${shows("level")} then ${c.level} end`,
  portrait:sql<boolean>`${shows("portrait")} and ${c.portraitUrl} <> ''`,
  updatedAt:c.updatedAt,
};
