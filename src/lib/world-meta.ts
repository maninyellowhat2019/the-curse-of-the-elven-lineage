import type { WorldArticleType, WorldVisibility } from "@/db/schema";

export const WORLD_TYPE_ORDER: WorldArticleType[] = [
  "RACE",
  "STATE",
  "LOCATION",
  "DEITY",
  "HISTORY",
  "CHARACTER",
  "BESTIARY",
];

/** Порядок типов внутри дерева: сначала государства, потом боги и география. */
export const WORLD_TREE_ORDER: Record<WorldArticleType, number> = {
  RACE: 0,
  STATE: 1,
  DEITY: 2,
  LOCATION: 3,
  HISTORY: 4,
  CHARACTER: 5,
  BESTIARY: 6,
};

export const WORLD_TYPE_LABEL: Record<WorldArticleType, string> = {
  RACE: "Раса и народ",
  STATE: "Государство",
  LOCATION: "Города и локации",
  DEITY: "Бог и религия",
  HISTORY: "Истории и легенды",
  CHARACTER: "Персонаж мира",
  BESTIARY: "Существо",
};

export const WORLD_CATEGORY_LABEL: Record<WorldArticleType, string> = {
  RACE: "Расы и народы", STATE: "Государства", LOCATION: "Города и локации",
  DEITY: "Религии и боги", HISTORY: "Истории и легенды", CHARACTER: "Персонажи мира", BESTIARY: "Бестиарий",
};

export const WORLD_TYPE_HINT: Record<WorldArticleType, string> = {
  RACE: "Корень мира: народ, культура и территория.",
  STATE: "Государство внутри расы.",
  LOCATION: "Город, деревня, крепость, регион, подземелье или другое место.",
  DEITY: "Бог или религия пантеона расы.",
  HISTORY: "Событие, исторический период, предание или артефакт.",
  CHARACTER: "Персонаж мира; можно связать с карточкой из «Персонажей».",
  BESTIARY: "Существо мира и места его обитания.",
};

export const WORLD_VISIBILITY_LABEL: Record<WorldVisibility, string> = {
  PUBLIC: "Публичная",
  DRAFT: "Черновик",
  SECRET: "Секрет",
};

/** Допустимые родители по типам. Типы вне таблицы родителя не имеют. */
export const WORLD_PARENT_TYPES: Partial<Record<WorldArticleType, WorldArticleType[]>> = {
  STATE: ["RACE"],
  LOCATION: ["RACE", "STATE", "LOCATION"],
  DEITY: ["RACE"],
};

/** Типы, у которых есть необязательное поле «Раса». */
export const WORLD_RACE_FIELD_TYPES: ReadonlySet<WorldArticleType> = new Set([
  "LOCATION",
  "HISTORY",
  "CHARACTER",
]);

export const WORLD_DEITY_LINK_TYPES: ReadonlySet<WorldArticleType> = new Set([
  "STATE",
  "LOCATION",
  "HISTORY",
  "CHARACTER",
]);

export const WORLD_CHARACTER_LINK_TYPES: ReadonlySet<WorldArticleType> = new Set([
  "LOCATION",
  "HISTORY",
  "CHARACTER",
]);

export const WORLD_ITEM_LINK_TYPES: ReadonlySet<WorldArticleType> = new Set([
  "STATE",
  "LOCATION",
  "HISTORY",
  "CHARACTER",
]);

export const WORLD_TREE_TYPES: WorldArticleType[] = [
  "RACE",
  "STATE",
  "LOCATION",
  "DEITY",
];

export function isWorldArticleType(value: unknown): value is WorldArticleType {
  return typeof value === "string" && Object.hasOwn(WORLD_TYPE_LABEL, value);
}

/** Compatibility for old bookmarked filters only. Persisted article types are strictly seven. */
export function worldTypeFromUrl(value: unknown): WorldArticleType | null {
  if (value === "SETTLEMENT") return "LOCATION";
  if (value === "LEGEND") return "HISTORY";
  return isWorldArticleType(value) ? value : null;
}

export function isWorldVisibility(value: unknown): value is WorldVisibility {
  return typeof value === "string" && Object.hasOwn(WORLD_VISIBILITY_LABEL, value);
}

export function worldParentTypes(type: WorldArticleType): WorldArticleType[] {
  return WORLD_PARENT_TYPES[type] ?? [];
}

export function worldTypeRequiresParent(type: WorldArticleType): boolean {
  return worldParentTypes(type).length > 0;
}

/** Проверяется до передачи идентификатора в PostgreSQL. */
export function isWorldId(value: unknown): value is string {
  return typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

/** Проверка прав в чистом виде (используется и в тестах). */
export function canReadWorldVisibility(viewer: { userId: string; role: string }, article: { createdBy: string; visibility: WorldVisibility }): boolean {
  return viewer.role === "DM" || article.visibility === "PUBLIC" ||
    (article.visibility === "DRAFT" && article.createdBy === viewer.userId);
}

/** Только видимые узлы: скрытые предки никогда не попадают в клиентскую модель. */
export function visibleWorldHierarchy<T extends { id: string; parentId: string | null; raceId: string | null }>(rows: T[]): T[] {
  const ids = new Set(rows.map((row) => row.id));
  return rows.map((row) => ({ ...row, parentId: row.parentId && ids.has(row.parentId) ? row.parentId : null,
    raceId: row.raceId && ids.has(row.raceId) ? row.raceId : null }));
}

export function worldAncestorIds(rows: { id: string; parentId: string | null }[], id: string): Set<string> {
  const byId = new Map(rows.map((row) => [row.id, row.parentId]));
  const seen = new Set<string>();
  let current: string | null = id;
  while (current && !seen.has(current)) {
    seen.add(current);
    current = byId.get(current) ?? null;
  }
  return seen;
}

/** Раса, её явные связи и видимая географическая ветка. */
export function worldRaceScope(rows: { id: string; type: WorldArticleType; parentId: string | null; raceId: string | null }[], raceId: string) {
  const visible = visibleWorldHierarchy(rows);
  if (!visible.some((row) => row.id === raceId && row.type === "RACE")) return { articleIds: [], habitatIds: [] };
  // Traverse only geographical ancestry. A raceId cross-link includes the
  // record itself, but must not pull in the record's whole subtree.
  const children = new Map<string, string[]>();
  for (const { id, parentId } of visible) {
    if (!parentId) continue;
    const siblings = children.get(parentId) ?? [];
    siblings.push(id);
    children.set(parentId, siblings);
  }
  const descendants = new Set([raceId]);
  const pending = [raceId];
  while (pending.length) {
    for (const id of children.get(pending.pop()!) ?? []) {
      if (descendants.has(id)) continue;
      descendants.add(id);
      pending.push(id);
    }
  }
  const articleIds = visible.filter(row => row.id === raceId || row.raceId === raceId ||
    (WORLD_TREE_TYPES.includes(row.type) && descendants.has(row.id))).map(row => row.id);
  const included = new Set(articleIds);
  return { articleIds, habitatIds: visible.filter((row) => included.has(row.id) && (row.type === "RACE" || row.type === "LOCATION")).map((row) => row.id) };
}

/** Build breadcrumbs from the already permission-filtered catalogue. */
export function worldPathFromOptions(rows: { id: string; title: string; parentId: string | null }[], articleId: string) {
  const byId = new Map(rows.map((row) => [row.id, row]));
  const path: { id: string; title: string }[] = [];
  const seen = new Set<string>();
  let current = byId.get(articleId);
  while (current && !seen.has(current.id) && path.length < 30) {
    seen.add(current.id);
    path.push({ id: current.id, title: current.title });
    current = current.parentId ? byId.get(current.parentId) : undefined;
  }
  return path.reverse();
}

/** JSON aggregates travel as text, independent of the database driver's JSON parser. */
export function decodeWorldRows<T>(value: string): T[] {
  const rows: unknown = JSON.parse(value);
  if (!Array.isArray(rows)) throw new Error("Invalid world query result");
  return rows as T[];
}
