import { characters, type Item, type Role } from "@/db/schema";
import { and, asc, eq, or } from "drizzle-orm";
import { getDb } from "@/db";

type Viewer = { userId: string; role: Role };

export function isItemAuthor(viewer: Viewer, item: Pick<Item, "createdBy">): boolean {
  return item.createdBy === viewer.userId;
}

/** Править и удалять предмет может автор карточки или мастер. */
export function canEditItem(viewer: Viewer, item: Pick<Item, "createdBy">): boolean {
  return viewer.role === "DM" || isItemAuthor(viewer, item);
}

/** Персонажи, которых пользователь может назначить владельцем предмета. */
export async function loadCharacterOptions(campaignId: string, viewer: Viewer) {
  return getDb()
    .select({ id: characters.id, name: characters.name, kind: characters.kind })
    .from(characters)
    .where(
      and(
        eq(characters.campaignId, campaignId),
        or(eq(characters.isHidden, false), eq(characters.ownerId, viewer.userId)),
      ),
    )
    .orderBy(asc(characters.name));
}
