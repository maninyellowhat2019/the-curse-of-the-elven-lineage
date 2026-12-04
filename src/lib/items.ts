import type { Item, Role } from "@/db/schema";

type Viewer = { userId: string; role: Role };

export function isItemAuthor(viewer: Viewer, item: Pick<Item, "createdBy">): boolean {
  return item.createdBy === viewer.userId;
}

/** Править и удалять предмет может автор карточки или мастер. */
export function canEditItem(viewer: Viewer, item: Pick<Item, "createdBy">): boolean {
  return viewer.role === "DM" || isItemAuthor(viewer, item);
}
