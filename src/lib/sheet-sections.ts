import { sql, type SQL } from "drizzle-orm";
import { characters as c, type Character } from "@/db/schema";
import { parseCharacterInput, MAX_ATTACKS, MAX_SPELLS, MAX_PORTRAIT_LENGTH, TEXT_LIMIT } from "./character-input";
import { ABILITY_KEYS, COINS, SKILLS, type AbilityKey } from "./dnd";
import type { Change } from "./sheet";
export class Invalid extends Error {}
function inputs(data: FormData) {
  const text = (key: string, max = TEXT_LIMIT, required = false) => {
    const value = data.get(key);
    if (typeof value !== "string" || value.length > max || required && !value.trim()) throw new Invalid("Проверьте заполнение и длину полей.");
    return value.trim();
  };
  const integer = (key: string, min: number, max: number) => {
    const raw = text(key, 16, true).replace("−", "-");
    const n = Number(raw);
    if (!/^[+-]?\d+$/.test(raw) || n < min || n > max) throw new Invalid("Нужно целое число от " + min + " до " + max + ".");
    return n;
  };
  const check = (key: string) => data.get(key) === "on";
  return {
    text,
    integer,
    check
  };
}
type Inputs = ReturnType<typeof inputs>;
type Expressions = Partial<Record<"spells" | "attacks" | "hitDiceSpent" | "abilities" | "saveProfs" | "skillProfs", SQL>>;
type Section = {
  fields: Change["fields"];
  expressions?: Expressions;
  entry?: Change["entry"];
  guard?: SQL;
  portrait?: string;
};
function parseHealth({
  integer
}: Inputs): Section {
  const fields: Change["fields"] = {};
  fields.hpMax = integer("hpMax", 0, 9999);
  fields.hpCurrent = integer("hpCurrent", 0, fields.hpMax);
  if (fields.hpCurrent > 0 || !fields.hpMax) fields.deathSuccesses = fields.deathFailures = 0;
  if (!fields.hpMax) fields.hpTemp = 0;
  if (!fields.hpCurrent) fields.concentration = "";
  return {
    fields
  };
}
function parseProfile(data: FormData, {
  text,
  integer,
  check
}: Inputs): Section {
  const fields: Change["fields"] = {};
  const expressions: Expressions = {};
  fields.name = text("name", 80, true);
  fields.level = integer("level", 1, 20);
  fields.race = text("race", 60);
  fields.charClass = text("charClass", 60);
  fields.publicName = text("publicName", 80);
  fields.publicBio = text("publicBio");
  fields.bio = text("bio");
  fields.usesMagic = check("usesMagic");
  fields.isHidden = !check("visible");
  fields.shareSheet = !fields.isHidden && check("shareSheet");
  fields.age = text("age", 40);
  fields.subclass = text("subclass", 60);
  fields.background = text("background", 80);
  fields.alignment = text("alignment", 60);
  fields.experience = integer("experience", 0, 999999);
  fields.appearance = text("appearance");
  fields.backstory = text("backstory");
  expressions.hitDiceSpent = sql`least(${c.hitDiceSpent},${fields.level})`;
  const portrait = data.has("portrait") ? text("portrait", MAX_PORTRAIT_LENGTH) : undefined;
  if (portrait && !portrait.startsWith("data:image/")) throw new Invalid("Неверный формат портрета.");
  return {
    fields,
    expressions,
    portrait
  };
}
function parseAbility({
  text,
  integer,
  check
}: Inputs): Section {
  const expressions: Expressions = {};
  const key = text("key", 3) as AbilityKey;
  if (!ABILITY_KEYS.includes(key)) throw new Invalid("Неизвестная характеристика.");
  const score = integer("score", 1, 30);
  const ranks = Object.fromEntries(SKILLS.filter(s => s.ability === key).map(s => [s.key, integer(s.key, 0, 2)]));
  expressions.abilities = sql`${c.abilities} || ${JSON.stringify({
    [key]: score
  })}::jsonb`;
  expressions.skillProfs = sql`${c.skillProfs} || ${JSON.stringify(ranks)}::jsonb`;
  expressions.saveProfs = sql`(${c.saveProfs} - ${key}::text) || ${JSON.stringify(check("save") ? [key] : [])}::jsonb`;
  return {
    fields: {},
    expressions
  };
}
function parseEntry(kind: "attacks" | "spells", data: FormData, {
  text,
  integer,
  check
}: Inputs): Section {
  const expressions: Expressions = {};
  const limit = kind === "spells" ? MAX_SPELLS : MAX_ATTACKS;
  const index = integer("index", 0, limit - 1);
  const remove = check("remove"),
    append = check("append") && !remove;
  const column = c[kind];
  const guard = append ? sql`jsonb_array_length(${column})=${index}` : sql`jsonb_array_length(${column})>${index}`;
  // Only one entry crosses the network. The revision condition protects
  // array positions even when a concurrent deletion shifts the indices.
  const row = remove ? {} : {
    ...Object.fromEntries(data),
    name: text("name", 80, true),
    ...(kind === "spells" ? {
      level: integer("level", 0, 9),
      manaCost: text("manaCost", 16) === "" ? null : integer("manaCost", 0, 9999)
    } : {})
  };
  const parsed = parseCharacterInput({
    name: "entry",
    [kind]: [row]
  });
  if (!parsed.ok) throw new Invalid(parsed.error);
  const entry: Change["entry"] = kind === "spells" ? {
    list: kind,
    index,
    value: remove ? null : parsed.value.spells[0]
  } : {
    list: kind,
    index,
    value: remove ? null : parsed.value.attacks[0]
  };
  expressions[kind] = remove ? sql`${column} - ${index}::int` : sql`jsonb_set(${column},ARRAY[${String(index)}::text],${JSON.stringify(entry.value)}::jsonb,true)`;
  return {
    fields: {},
    expressions,
    entry,
    guard
  };
}
export function parseSection(data: FormData): Section {
  const input = inputs(data);
  const {
    text,
    integer
  } = input;
  const kind = data.get("section");
  const fields: Change["fields"] = {};
  switch (kind) {
    case "health":
      return parseHealth(input);
    case "profile":
      return parseProfile(data, input);
    case "ability":
      return parseAbility(input);
    case "spells":
    case "attacks":
      return parseEntry(kind, data, input);
    case "ac":
      fields.ac = integer("ac", 0, 99);
      break;
    case "speed":
      fields.speed = integer("speed", 0, 999);
      break;
    case "combat":
      fields.hitDice = text("hitDice", 20);
      fields.darkvision = integer("darkvision", 0, 999);
      fields.exhaustion = integer("exhaustion", 0, 6);
      break;
    case "mana":
      fields.manaMax = integer("manaMax", 0, 9999);
      fields.mana = integer("mana", 0, fields.manaMax);
      break;
    case "features":
      fields.features = text("features");
      fields.traits = text("traits");
      break;
    case "notes":
      fields.notes = text("notes");
      break;
    case "equipment":
      fields.equipment = text("equipment");
      fields.coins = Object.fromEntries(COINS.map(v => [v.key, integer(v.key, 0, 9999999)])) as Character["coins"];
      break;
    case "magic":
      {
        const key = text("spellAbility", 4);
        if (key !== "none" && !ABILITY_KEYS.includes(key as AbilityKey)) throw new Invalid("Выберите характеристику.");
        fields.spellAbility = key as Character["spellAbility"];
        break;
      }
    case "dc":
      fields.spellDcOverride = text("override", 16) === "" ? null : integer("override", 0, 9999);
      break;
    case "bonus":
      fields.spellAttackOverride = text("override", 16) === "" ? null : integer("override", -9999, 9999);
      break;
    default:
      throw new Invalid("Неизвестный раздел.");
  }
  return {
    fields
  };
}
