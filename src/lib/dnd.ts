export type AbilityKey = "str" | "dex" | "con" | "int" | "wis" | "cha";

export const ABILITIES: ReadonlyArray<{ key: AbilityKey; label: string; short: string }> = [
  { key: "str", label: "Сила", short: "СИЛ" },
  { key: "dex", label: "Ловкость", short: "ЛОВ" },
  { key: "con", label: "Телосложение", short: "ТЕЛ" },
  { key: "int", label: "Интеллект", short: "ИНТ" },
  { key: "wis", label: "Мудрость", short: "МДР" },
  { key: "cha", label: "Харизма", short: "ХАР" },
];

export const ABILITY_KEYS: AbilityKey[] = ABILITIES.map((ability) => ability.key);

export type Abilities = Record<AbilityKey, number>;

export const DEFAULT_ABILITIES: Abilities = {
  str: 10,
  dex: 10,
  con: 10,
  int: 10,
  wis: 10,
  cha: 10,
};

export function abilityLabel(key: AbilityKey): string {
  return ABILITIES.find((ability) => ability.key === key)?.label ?? key;
}

export type SkillKey =
  | "acrobatics"
  | "animalHandling"
  | "arcana"
  | "athletics"
  | "deception"
  | "history"
  | "insight"
  | "intimidation"
  | "investigation"
  | "medicine"
  | "nature"
  | "perception"
  | "performance"
  | "persuasion"
  | "religion"
  | "sleightOfHand"
  | "stealth"
  | "survival";

export const SKILLS: ReadonlyArray<{ key: SkillKey; label: string; ability: AbilityKey }> = [
  { key: "acrobatics", label: "Акробатика", ability: "dex" },
  { key: "animalHandling", label: "Уход за животными", ability: "wis" },
  { key: "arcana", label: "Магия", ability: "int" },
  { key: "athletics", label: "Атлетика", ability: "str" },
  { key: "deception", label: "Обман", ability: "cha" },
  { key: "history", label: "История", ability: "int" },
  { key: "insight", label: "Проницательность", ability: "wis" },
  { key: "intimidation", label: "Запугивание", ability: "cha" },
  { key: "investigation", label: "Анализ", ability: "int" },
  { key: "medicine", label: "Медицина", ability: "wis" },
  { key: "nature", label: "Природа", ability: "int" },
  { key: "perception", label: "Восприятие", ability: "wis" },
  { key: "performance", label: "Выступление", ability: "cha" },
  { key: "persuasion", label: "Убеждение", ability: "cha" },
  { key: "religion", label: "Религия", ability: "int" },
  { key: "sleightOfHand", label: "Ловкость рук", ability: "dex" },
  { key: "stealth", label: "Скрытность", ability: "dex" },
  { key: "survival", label: "Выживание", ability: "wis" },
];

/** 0 — без владения, 1 — владение, 2 — экспертиза. */
export type SkillRank = 0 | 1 | 2;
export type SkillRanks = Partial<Record<SkillKey, SkillRank>>;

export const SPELL_SCHOOLS = [
  "Воплощение",
  "Вызов",
  "Иллюзия",
  "Некромантия",
  "Ограждение",
  "Очарование",
  "Преобразование",
  "Прорицание",
] as const;

export const SPELL_LEVELS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9] as const;

export type EntityKind = "PC" | "NPC";

export type Attack = {
  name: string;
  bonus: string;
  damage: string;
  notes: string;
};

export type Spell = {
  manaCost?: number | null;
  name: string;
  level: number;
  school: string;
  castingTime: string;
  range: string;
  components: string;
  duration: string;
  description: string;
};

export type Coins = { cp: number; sp: number; ep: number; gp: number; pp: number };

export const EMPTY_COINS: Coins = { cp: 0, sp: 0, ep: 0, gp: 0, pp: 0 };

export const COINS: ReadonlyArray<{ key: keyof Coins; label: string; title: string }> = [
  { key: "pp", label: "ПМ", title: "Платина" },
  { key: "gp", label: "ЗМ", title: "Золото" },
  { key: "ep", label: "ЭМ", title: "Электрум" },
  { key: "sp", label: "СМ", title: "Серебро" },
  { key: "cp", label: "ММ", title: "Медь" },
];

export type CoinKey = keyof Coins;

/** Короткие обозначения монет для цен предметов. */
export const COIN_SHORT: Record<CoinKey, string> = {
  pp: "пм",
  gp: "зм",
  ep: "эм",
  sp: "см",
  cp: "мм",
};

export type ItemKind =
  | "weapon"
  | "armor"
  | "shield"
  | "potion"
  | "scroll"
  | "ring"
  | "wand"
  | "rod"
  | "staff"
  | "tool"
  | "gear"
  | "treasure"
  | "misc";

export const ITEM_KINDS: ReadonlyArray<{ key: ItemKind; label: string }> = [
  { key: "weapon", label: "Оружие" },
  { key: "armor", label: "Броня" },
  { key: "shield", label: "Щит" },
  { key: "potion", label: "Зелье" },
  { key: "scroll", label: "Свиток" },
  { key: "ring", label: "Кольцо" },
  { key: "wand", label: "Палочка" },
  { key: "rod", label: "Жезл" },
  { key: "staff", label: "Посох" },
  { key: "tool", label: "Инструмент" },
  { key: "gear", label: "Снаряжение" },
  { key: "treasure", label: "Сокровище" },
  { key: "misc", label: "Прочее" },
];

export const ITEM_KIND_KEYS: ItemKind[] = ITEM_KINDS.map((kind) => kind.key);

export type ItemRarity = "common" | "uncommon" | "rare" | "veryRare" | "legendary" | "artifact" | "varies";

export const ITEM_RARITIES: ReadonlyArray<{ key: ItemRarity; label: string }> = [
  { key: "common", label: "Обычный" },
  { key: "uncommon", label: "Необычный" },
  { key: "rare", label: "Редкий" },
  { key: "veryRare", label: "Очень редкий" },
  { key: "legendary", label: "Легендарный" },
  { key: "artifact", label: "Артефакт" },
  { key: "varies", label: "Вариант" },
];

export const ITEM_RARITY_KEYS: ItemRarity[] = ITEM_RARITIES.map((rarity) => rarity.key);

export function itemKindLabel(key: ItemKind): string {
  return ITEM_KINDS.find((kind) => kind.key === key)?.label ?? key;
}

export function itemRarityLabel(key: ItemRarity): string {
  return ITEM_RARITIES.find((rarity) => rarity.key === key)?.label ?? key;
}

/** Цена предмета в виде «25 зм»; пустая строка, если цена не указана. */
export function formatItemPrice(amount: number, coin: CoinKey): string {
  if (!Number.isFinite(amount) || amount <= 0) {
    return "";
  }

  return `${amount} ${COIN_SHORT[coin] ?? COIN_SHORT.gp}`;
}

export function abilityModifier(score: number): number {
  return Math.floor((Number(score) - 10) / 2);
}

export function proficiencyBonus(level: number): number {
  const safeLevel = Math.min(20, Math.max(1, Math.trunc(Number(level)) || 1));

  return 2 + Math.floor((safeLevel - 1) / 4);
}

export function formatModifier(value: number): string {
  return value >= 0 ? `+${value}` : String(value);
}

export function skillModifier(
  abilities: Abilities,
  ranks: SkillRanks,
  key: SkillKey,
  prof: number,
): number {
  const skill = SKILLS.find((entry) => entry.key === key);

  if (!skill) {
    return 0;
  }

  const rank = ranks[key] ?? 0;

  return abilityModifier(abilities[skill.ability]) + rank * prof;
}

export function saveModifier(
  abilities: Abilities,
  saveProfs: AbilityKey[],
  key: AbilityKey,
  prof: number,
): number {
  return abilityModifier(abilities[key]) + (saveProfs.includes(key) ? prof : 0);
}

export function passivePerception(abilities: Abilities, ranks: SkillRanks, prof: number): number {
  return 10 + skillModifier(abilities, ranks, "perception", prof);
}

export function spellSaveDc(ability: AbilityKey | "none", abilities: Abilities, prof: number): number | null {
  if (ability === "none") {
    return null;
  }

  return 8 + prof + abilityModifier(abilities[ability]);
}

export function spellAttackBonus(
  ability: AbilityKey | "none",
  abilities: Abilities,
  prof: number,
): number | null {
  if (ability === "none") {
    return null;
  }

  return prof + abilityModifier(abilities[ability]);
}

export function spellLevelLabel(level: number): string {
  if (level === 0) {
    return "Заговоры";
  }

  return `${level}-й уровень`;
}
