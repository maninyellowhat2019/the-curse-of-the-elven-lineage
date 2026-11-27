import type { Role } from "@/db/schema";

/**
 * Единая точка проверки прав. Любая выдача данных должна идти через эти функции,
 * а не через проверки в интерфейсе.
 *
 * Текущие правила (этап 0):
 *  - мастер видит всё;
 *  - игроки видят только публичный контент;
 *  - закрытые материалы мастера (монстры, карты, сценарии, сюжет) игрокам не отдаются.
 *
 * Дальше сюда добавятся проверки владельца (заметки, персонажи) и уровня кампании.
 */

export function isDm(role: Role): boolean {
  return role === "DM";
}

export function canViewDmContent(role: Role): boolean {
  return isDm(role);
}

export function canEditSharedContent(role: Role): boolean {
  return isDm(role);
}

export function canViewSharedContent(_role: Role): boolean {
  return true;
}

export function canPublishNotes(_role: Role): boolean {
  return true;
}
