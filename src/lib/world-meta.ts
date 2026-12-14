import type { WorldArticleType, WorldVisibility } from "@/db/schema";

export const WORLD_TYPE_ORDER: WorldArticleType[] = [
  "RACE",
  "STATE",
  "SETTLEMENT",
  "LOCATION",
  "DEITY",
  "HISTORY",
  "LEGEND",
  "CHARACTER",
  "BESTIARY",
];

/** Порядок типов внутри дерева: сначала государства, потом боги и география. */
export const WORLD_TREE_ORDER: Record<WorldArticleType, number> = {
  RACE: 0,
  STATE: 1,
  DEITY: 2,
  SETTLEMENT: 3,
  LOCATION: 4,
  HISTORY: 5,
  LEGEND: 6,
  CHARACTER: 7,
  BESTIARY: 8,
};

export const WORLD_TYPE_LABEL: Record<WorldArticleType, string> = {
  RACE: "Раса и народ",
  STATE: "Государство",
  SETTLEMENT: "Город и поселение",
  LOCATION: "Локация",
  DEITY: "Бог и религия",
  HISTORY: "История",
  LEGEND: "Легенда и артефакт",
  CHARACTER: "Персонаж мира",
  BESTIARY: "Существо",
};

export const WORLD_CATEGORY_LABEL: Record<WorldArticleType, string> = {
  RACE: "Расы и народы", STATE: "Государства", SETTLEMENT: "Города и поселения", LOCATION: "Локации",
  DEITY: "Религии и боги", HISTORY: "События и история", LEGEND: "Легенды и артефакты", CHARACTER: "Персонажи мира", BESTIARY: "Бестиарий",
};

export const WORLD_TYPE_HINT: Record<WorldArticleType, string> = {
  RACE: "Корень мира: народ, культура и территория.",
  STATE: "Государство внутри расы.",
  SETTLEMENT: "Город, деревня или крепость на территории.",
  LOCATION: "Регион, подземелье, руина или отдельное место.",
  DEITY: "Бог или религия пантеона расы.",
  HISTORY: "Событие или период общей истории мира.",
  LEGEND: "Предание, артефакт или важная история.",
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
  SETTLEMENT: ["RACE", "STATE", "LOCATION"],
  LOCATION: ["RACE", "STATE", "LOCATION"],
  DEITY: ["RACE"],
};

/** Типы, у которых есть необязательное поле «Раса». */
export const WORLD_RACE_FIELD_TYPES: ReadonlySet<WorldArticleType> = new Set([
  "SETTLEMENT",
  "LOCATION",
  "HISTORY",
  "LEGEND",
  "CHARACTER",
]);

export const WORLD_DEITY_LINK_TYPES: ReadonlySet<WorldArticleType> = new Set([
  "STATE",
  "SETTLEMENT",
  "LOCATION",
  "HISTORY",
  "LEGEND",
  "CHARACTER",
]);

export const WORLD_CHARACTER_LINK_TYPES: ReadonlySet<WorldArticleType> = new Set([
  "SETTLEMENT",
  "LOCATION",
  "HISTORY",
  "LEGEND",
  "CHARACTER",
]);

export const WORLD_ITEM_LINK_TYPES: ReadonlySet<WorldArticleType> = new Set([
  "STATE",
  "SETTLEMENT",
  "LOCATION",
  "HISTORY",
  "LEGEND",
  "CHARACTER",
]);

export const WORLD_TREE_TYPES: WorldArticleType[] = [
  "RACE",
  "STATE",
  "SETTLEMENT",
  "LOCATION",
  "DEITY",
];

export function isWorldArticleType(value: unknown): value is WorldArticleType {
  return typeof value === "string" && Object.hasOwn(WORLD_TYPE_LABEL, value);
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
  const articleIds = visible.filter((row) => row.id === raceId || row.raceId === raceId ||
    (WORLD_TREE_TYPES.includes(row.type) && worldAncestorIds(visible, row.id).has(raceId))).map((row) => row.id);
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
