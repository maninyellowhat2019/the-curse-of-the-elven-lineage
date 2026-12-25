import type { Item } from "@/db/schema";
import {
  COIN_SHORT,
  ITEM_KIND_KEYS,
  ITEM_RARITY_KEYS,
  type CoinKey,
  type ItemKind,
  type ItemRarity,
} from "./dnd";

export type ItemInput = {
  name: string;
  kind: ItemKind;
  rarity: ItemRarity;
  /** id персонажа-владельца; пустая строка — не указан. */
  ownerCharacterId: string;
  weight: number;
  priceAmount: number;
  priceCoin: CoinKey;
  properties: string;
  description: string;
  portraitUrl: string;
};

export const MAX_ITEM_IMAGE_LENGTH = 900_000;

export const NAME_LIMIT = 80;
export const TEXT_LIMIT = 5_000;

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const COIN_KEYS = Object.keys(COIN_SHORT) as CoinKey[];

type ParseResult = { ok: true; value: ItemInput } | { ok: false; error: string };

function asString(value: unknown, max = 120): string {
  return typeof value === "string" ? value.slice(0, max) : "";
}

function asInt(value: unknown, fallback: number, min: number, max: number): number {
  const parsed = typeof value === "number" ? value : Number.parseInt(String(value ?? ""), 10);

  if (!Number.isFinite(parsed)) {
    return fallback;
  }

  return Math.min(max, Math.max(min, Math.trunc(parsed)));
}

export function emptyItemInput(): ItemInput {
  return {
    name: "",
    kind: "misc",
    rarity: "common",
    ownerCharacterId: "",
    weight: 0,
    priceAmount: 0,
    priceCoin: "gp",
    properties: "",
    description: "",
    portraitUrl: "",
  };
}

export function parseItemInput(raw: unknown): ParseResult {
  if (!raw || typeof raw !== "object") {
    return { ok: false, error: "Некорректные данные предмета." };
  }

  const source = raw as Record<string, unknown>;
  if ((typeof source.name === "string" && source.name.length > NAME_LIMIT) ||
      [source.description,source.properties].some(value => typeof value === "string" && value.length > TEXT_LIMIT))
    return {ok:false,error:"Название или описание предмета превышает допустимую длину."};
  const name = asString(source.name, NAME_LIMIT).trim();

  if (!name) {
    return { ok: false, error: "Укажите название предмета." };
  }

  const portraitSource = typeof source.portraitUrl === "string" ? source.portraitUrl : "";

  if (portraitSource.length > MAX_ITEM_IMAGE_LENGTH) {
    return { ok: false, error: "Изображение слишком большое. Попробуйте другую картинку." };
  }

  const ownerSource = typeof source.ownerCharacterId === "string" ? source.ownerCharacterId.trim() : "";
  if ((source.ownerCharacterId != null && typeof source.ownerCharacterId !== "string") || (ownerSource && !UUID_PATTERN.test(ownerSource))) return {ok:false,error:"Некорректный владелец предмета."};
  const ownerCharacterId = ownerSource;

  return {
    ok: true,
    value: {
      name,
      kind: ITEM_KIND_KEYS.includes(source.kind as ItemKind) ? (source.kind as ItemKind) : "misc",
      rarity: ITEM_RARITY_KEYS.includes(source.rarity as ItemRarity)
        ? (source.rarity as ItemRarity)
        : "common",
      ownerCharacterId,
      weight: asInt(source.weight, 0, 0, 99_999),
      priceAmount: asInt(source.priceAmount, 0, 0, 9_999_999),
      priceCoin: COIN_KEYS.includes(source.priceCoin as CoinKey) ? (source.priceCoin as CoinKey) : "gp",
      properties: asString(source.properties, TEXT_LIMIT),
      description: asString(source.description, TEXT_LIMIT),
      portraitUrl: portraitSource.startsWith("data:image/") ? portraitSource : "",
    },
  };
}

export function itemToInput(item: Item): ItemInput {
  return {
    name: item.name,
    kind: item.kind,
    rarity: item.rarity,
    ownerCharacterId: item.ownerCharacterId ?? "",
    weight: item.weight,
    priceAmount: item.priceAmount,
    priceCoin: item.priceCoin,
    properties: item.properties,
    description: item.description,
    portraitUrl: item.portraitUrl,
  };
}
