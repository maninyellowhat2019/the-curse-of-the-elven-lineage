import type { Character, Role } from "@/db/schema";
import type { EntityKind } from "@/lib/dnd";

type Viewer = { userId: string; role: Role };

export function isCharacterOwner(viewer: Viewer, character: Pick<Character, "ownerId">): boolean {
  return character.ownerId === viewer.userId;
}

/**
 * Скрытый персонаж не виден никому, кроме владельца, — включая мастера.
 * Остальные видят хотя бы общую карточку.
 */
export function canViewCharacter(
  viewer: Viewer,
  character: Pick<Character, "ownerId" | "isHidden">,
): boolean {
  if (isCharacterOwner(viewer, character)) {
    return true;
  }

  return !character.isHidden;
}

/**
 * Характеристики, HP, снаряжение и заметки видит только владелец.
 * NPC — общие персонажи кампании, у них открыт весь лист.
 */
export function canSeePrivateSheet(viewer: Viewer, character: Character): boolean {
  if (isCharacterOwner(viewer, character)) {
    return true;
  }

  return character.kind === "NPC";
}

export function canEditCharacter(viewer: Viewer, character: Character): boolean {
  return isCharacterOwner(viewer, character);
}

export function canCreateKind(role: Role, kind: EntityKind): boolean {
  return kind === "PC" || role === "DM";
}
