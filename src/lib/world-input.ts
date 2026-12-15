import type { WorldArticle, WorldArticleType, WorldVisibility } from "@/db/schema";
import {
  isWorldArticleType,
  isWorldVisibility,
  isWorldId,
  worldTypeRequiresParent,
} from "./world-meta";

export const WORLD_TITLE_LIMIT = 150;
export const WORLD_SUMMARY_LIMIT = 500;
export const WORLD_BODY_LIMIT = 30_000;
export const WORLD_IMAGE_LIMIT = 6;
/** Ограничение на одну data-строку, чтобы не принимать гигантский payload. */
export const WORLD_IMAGE_MAX_LENGTH = 3_000_000;
export const WORLD_IMAGE_TOTAL_LIMIT = 3_300_000;
export const WORLD_IMAGE_UPLOAD_TARGET = 500_000;
export const WORLD_LINK_LIMIT = 60;
export const WORLD_TAG_NAME_LIMIT = 40;

export type WorldArticleInput = {
  type: WorldArticleType;
  title: string;
  summary: string;
  body: string;
  inlineLinks?: Record<string,string>;
  visibility: WorldVisibility;
  parentId: string | null;
  raceId: string | null;
  images: string[];
  tagIds: string[];
  deityIds: string[];
  habitatIds: string[];
  relatedIds: string[];
  characterIds: string[];
  itemIds: string[];
};

type ParseResult =
  | { ok: true; value: WorldArticleInput }
  | { ok: false; error: string };

function asString(value: unknown, max: number): string {
  return typeof value === "string" ? value.slice(0, max) : "";
}

function asUuid(value: unknown): string | null {
  return isWorldId(value) ? value : null;
}

function asUuidList(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }

  const unique = new Set<string>();

  for (const item of value) {
    const id = asUuid(item);

    if (id) {
      unique.add(id);
    }

    if (unique.size >= WORLD_LINK_LIMIT) {
      break;
    }
  }

  return [...unique];
}

function isImageDataUrl(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.length <= WORLD_IMAGE_MAX_LENGTH &&
    /^data:image\/(?:png|jpe?g|webp);base64,[A-Za-z0-9+/]+={0,2}$/i.test(value)
  );
}

export function emptyWorldArticleInput(type: WorldArticleType = "RACE"): WorldArticleInput {
  return {
    type,
    title: "",
    summary: "",
    body: "",
    visibility: "DRAFT",
    parentId: null,
    raceId: null,
    images: [],
    tagIds: [],
    deityIds: [],
    habitatIds: [],
    relatedIds: [],
    characterIds: [],
    itemIds: [],
  };
}

export function parseWorldArticleInput(raw: unknown, editing = false, existingImages: string[] = []): ParseResult {
  if (!raw || typeof raw !== "object") {
    return { ok: false, error: "Некорректные данные статьи." };
  }

  const source = raw as Record<string, unknown>;

  if (!isWorldArticleType(source.type)) {
    return { ok: false, error: "Выберите тип статьи." };
  }

  const type = source.type;
  const title = asString(source.title, WORLD_TITLE_LIMIT).trim();

  if (!title) {
    return { ok: false, error: "Укажите название статьи." };
  }

  const visibility: WorldVisibility = isWorldVisibility(source.visibility)
    ? source.visibility
    : "DRAFT";

  const parentId = asUuid(source.parentId);

  if (!editing && worldTypeRequiresParent(type) && !parentId) {
    return { ok: false, error: "Выберите родительскую статью для этого типа." };
  }

  if (!Array.isArray(source.images) || source.images.length > WORLD_IMAGE_LIMIT) {
    return { ok: false, error: `Можно добавить не больше ${WORLD_IMAGE_LIMIT} изображений.` };
  }
  const images: string[] = [];
  let uploadSize = 0;
  for (const image of source.images) {
    // Existing images are referenced by their position, never by client-supplied URLs.
    if (editing && image && typeof image === "object" && "existing" in image &&
      typeof image.existing === "number" && Number.isInteger(image.existing) && image.existing >= 0 && image.existing < existingImages.length) {
      images.push(existingImages[image.existing]);
    } else if (isImageDataUrl(image)) {
      images.push(image);
      uploadSize += image.length;
    } else {
      return { ok: false, error: "Одно из изображений повреждено или превышает допустимый размер." };
    }
  }
  if (uploadSize > WORLD_IMAGE_TOTAL_LIMIT) {
    return { ok: false, error: "Новые изображения слишком большие. Уменьшите их или добавляйте по частям." };
  }
  for (const [field, limit] of [["title", WORLD_TITLE_LIMIT], ["summary", WORLD_SUMMARY_LIMIT], ["body", WORLD_BODY_LIMIT]] as const) {
    if (typeof source[field] !== "string" || source[field].length > limit) return { ok: false, error: "Превышено ограничение длины текста." };
  }
  for (const field of ["tagIds", "deityIds", "habitatIds", "relatedIds", "characterIds", "itemIds"] as const) {
    if (!Array.isArray(source[field]) || source[field].length > WORLD_LINK_LIMIT || source[field].some((id) => !isWorldId(id))) {
      return { ok: false, error: "Некорректный список связей или превышен лимит связей." };
    }
  }
  if (!isWorldVisibility(source.visibility)) return { ok: false, error: "Выберите видимость статьи." };
  if ((source.parentId != null && !isWorldId(source.parentId)) || (source.raceId != null && !isWorldId(source.raceId))) return { ok: false, error: "Некорректная родительская статья или раса." };

  return {
    ok: true,
    value: {
      type,
      title,
      summary: asString(source.summary, WORLD_SUMMARY_LIMIT).trim(),
      body: asString(source.body, WORLD_BODY_LIMIT),
      visibility,
      parentId: worldTypeRequiresParent(type) ? parentId : null,
      raceId: asUuid(source.raceId),
      images,
      tagIds: asUuidList(source.tagIds),
      deityIds: asUuidList(source.deityIds),
      habitatIds: asUuidList(source.habitatIds),
      relatedIds: asUuidList(source.relatedIds),
      characterIds: asUuidList(source.characterIds),
      itemIds: asUuidList(source.itemIds),
    },
  };
}

export function worldArticleToInput(article: WorldArticle): WorldArticleInput {
  return {
    type: article.type,
    title: article.title,
    summary: article.summary,
    body: article.body,
    visibility: article.visibility,
    parentId: article.parentId,
    raceId: article.raceId,
    images: Array.isArray(article.images) ? article.images : [],
    tagIds: [],
    deityIds: [],
    habitatIds: [],
    relatedIds: [],
    characterIds: [],
    itemIds: [],
  };
}

/** Ключ для проверки уникальности названия без учёта регистра. */
export function worldTitleKey(title: string): string {
  return title.trim().toLowerCase();
}
