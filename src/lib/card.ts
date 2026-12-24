import { and, eq, or, sql, type SQL } from "drizzle-orm";
import { characters as c } from "@/db/schema";

// Every shared surface uses the same name, including search and sort keys.
export const cardName = sql<string>`coalesce(nullif(${c.publicName}, ''), ${c.name})`;
export const published = () => and(eq(c.isHidden,false),eq(c.draftStep,0));
// Keep prior opt-ins for showing item ownership. Sharing a card does not
// automatically grant anyone access to the character's inventory.
export const itemOwnerVisible = (userId:string) => or(eq(c.ownerId,userId),
  and(published(),sql<boolean>`${c.openFields} @> '["items"]'::jsonb`));
export const portraitVisible = (userId:string | SQL<string>) => or(eq(c.ownerId,userId),published());

// Always use with published() or the owner's private preview. Old open_fields
// values must not produce different cards in the list and the detail view.
export const cardColumns = {
  id:c.id, kind:c.kind, name:cardName, publicBio:c.publicBio,
  race:c.race, charClass:c.charClass, level:c.level,
  portrait:sql<boolean>`${c.portraitUrl} <> ''`,
  updatedAt:c.updatedAt,
};
