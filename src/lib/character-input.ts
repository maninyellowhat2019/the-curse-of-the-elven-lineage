import {
  ABILITY_KEYS,
  DEFAULT_ABILITIES,
  EMPTY_COINS,
  SKILLS,
  SPELL_LEVELS,
  type Abilities,
  type AbilityKey,
  type Attack,
  type Coins,
  type EntityKind,
  type SkillRank,
  type SkillRanks,
  type Spell,
} from "./dnd";

export type CharacterInput = {
  kind: EntityKind;
  isHidden: boolean;
  shareSheet: boolean;
  spellDcOverride: number | null;
  spellAttackOverride: number | null;
  publicName: string;
  publicBio: string;
  usesMagic: boolean;
  manaMax: number;
  mana: number;
  name: string;
  age: string;
  race: string;
  charClass: string;
  subclass: string;
  level: number;
  background: string;
  alignment: string;
  experience: number;
  portraitUrl: string;
  bio: string;
  abilities: Abilities;
  saveProfs: AbilityKey[];
  skillProfs: SkillRanks;
  hpMax: number;
  hpCurrent: number;
  hpTemp: number;
  hitDice: string;
  ac: number;
  speed: number;
  darkvision: number;
  inspiration: boolean;
  exhaustion: number;
  conditions: string[];
  spellAbility: AbilityKey | "none";
  attacks: Attack[];
  spells: Spell[];
  spellSlots: Record<string, number>;
  coins: Coins;
  features: string;
  traits: string;
  equipment: string;
  notes: string;
  backstory: string;
  appearance: string;
};

export const MAX_PC_PER_PLAYER = 5;
export const MAX_PORTRAIT_LENGTH = 900_000;

export const MAX_SPELLS = 200;
export const MAX_ATTACKS = 50;
export const SPELL_DESCRIPTION_LIMIT = 4000;
export const TEXT_LIMIT = 20_000;
const SHORT_LIMIT = 120;
const NAME_LIMIT = 80;

type ParseResult =
  | { ok: true; value: CharacterInput }
  | { ok: false; error: string };

function asString(value: unknown, max = SHORT_LIMIT): string {
  return typeof value === "string" ? value.slice(0, max) : "";
}

function asInt(value: unknown, fallback: number, min: number, max: number): number {
  const parsed = typeof value === "number" ? value : Number.parseInt(String(value ?? ""), 10);

  if (!Number.isFinite(parsed)) {
    return fallback;
  }

  return Math.min(max, Math.max(min, Math.trunc(parsed)));
}

export function emptyCharacterInput(kind: EntityKind = "PC"): CharacterInput {
  return {
    kind,
    isHidden: true, shareSheet:false, spellDcOverride:null, spellAttackOverride:null, publicName:"", publicBio:"",
    usesMagic:false, mana:0, manaMax:0,
    name: "",
    age: "",
    race: "",
    charClass: "",
    subclass: "",
    level: 1,
    background: "",
    alignment: "",
    experience: 0,
    portraitUrl: "",
    bio: "",
    abilities: { ...DEFAULT_ABILITIES },
    saveProfs: [],
    skillProfs: {},
    hpMax: 0,
    hpCurrent: 0,
    hpTemp: 0,
    hitDice: "",
    ac: 10,
    speed: 30,
    darkvision: 0,
    inspiration: false,
    exhaustion: 0,
    conditions: [],
    spellAbility: "none",
    attacks: [],
    spells: [],
    spellSlots: {},
    coins: { ...EMPTY_COINS },
    features: "",
    traits: "",
    equipment: "",
    notes: "",
    backstory: "",
    appearance: "",
  };
}

export function parseCharacterInput(raw: unknown): ParseResult {
  if (!raw || typeof raw !== "object") {
    return { ok: false, error: "Некорректные данные персонажа." };
  }

  const source = raw as Record<string, unknown>;
  for (const [field, limit] of Object.entries({
    name:NAME_LIMIT, publicName:NAME_LIMIT, age:40, race:60, charClass:60, subclass:60, background:80,
    alignment:60, hitDice:20, bio:TEXT_LIMIT, publicBio:TEXT_LIMIT, features:TEXT_LIMIT,
    traits:TEXT_LIMIT, equipment:TEXT_LIMIT, notes:TEXT_LIMIT, backstory:TEXT_LIMIT, appearance:TEXT_LIMIT,
  })) {
    const value = source[field];
    if (typeof value === "string" && value.length > limit)
      return {ok:false, error:"Слишком длинное поле. Максимум символов — " + limit};
  }
  for (const [key,label,limit,lengths] of [
    ["attacks","Атаки",MAX_ATTACKS,{name:NAME_LIMIT,bonus:20,damage:80,notes:300}],
    ["spells","Заклинания",MAX_SPELLS,{name:NAME_LIMIT,school:40,castingTime:40,range:40,components:40,duration:60,description:SPELL_DESCRIPTION_LIMIT}],
  ] as const) {
    const list = source[key];
    if (list === undefined) continue;
    if (!Array.isArray(list) || list.length > limit) return {ok:false,error:label+" — максимум "+limit+" записей."};
    for (const [index,row] of list.entries()) {
      if (!row || typeof row !== "object" || Array.isArray(row)) return {ok:false,error:label+" — проверьте запись "+(index+1)};
      for (const [field,max] of Object.entries(lengths)) {
        const value = row[field];
        if (value !== undefined && (typeof value !== "string" || value.length > max))
          return {ok:false,error:label+" · запись "+(index+1)+". Допустимая длина поля — "+max+" символов."};
      }
    }
  }
  if (Array.isArray(source.conditions) && (source.conditions.length > 30 ||
      source.conditions.some(value => typeof value !== "string" || value.length > 80)))
    return {ok:false,error:"Допустимо до 30 состояний по 80 символов."};
  const name = asString(source.name, NAME_LIMIT).trim();

  if (!name) {
    return { ok: false, error: "Укажите имя персонажа." };
  }

  for(const [key,limit,label] of [["mana","manaMax","Мана"],["hpCurrent","hpMax","Хиты"]] as const){
    const value=Number(source[key]??0), max=Number(source[limit]??0);
    if(!Number.isInteger(max)||!Number.isInteger(value)||max<0||max>9999||value<0||value>max)
      return {ok:false,error:label+" — укажите целые значения от 0 до 9999. Остаток не может превышать максимум."};
  }
  const abilitiesSource = (source.abilities ?? {}) as Record<string, unknown>;
  const abilities = { ...DEFAULT_ABILITIES };

  for (const key of ABILITY_KEYS) {
    abilities[key] = asInt(abilitiesSource[key], 10, 1, 30);
  }

  const saveProfs = Array.isArray(source.saveProfs)
    ? [...new Set(source.saveProfs.filter((key): key is AbilityKey => ABILITY_KEYS.includes(key as AbilityKey)))]
    : [];

  const skillsSource = (source.skillProfs ?? {}) as Record<string, unknown>;
  const skillProfs: SkillRanks = {};

  for (const skill of SKILLS) {
    const rank = asInt(skillsSource[skill.key], 0, 0, 2) as SkillRank;

    if (rank > 0) {
      skillProfs[skill.key] = rank;
    }
  }

  const attacks: Attack[] = Array.isArray(source.attacks)
    ? source.attacks.map((entry) => {
        const item = (entry ?? {}) as Record<string, unknown>;

        return {
          name: asString(item.name, NAME_LIMIT),
          bonus: asString(item.bonus, 20),
          damage: asString(item.damage, 80),
          notes: asString(item.notes, 300),
        };
      })
    : [];

  const validOptional=(value:unknown,min:number,max:number)=>value==null ||
    (typeof value==="number"&&Number.isInteger(value)&&value>=min&&value<=max);
  if(!validOptional(source.spellDcOverride,0,9999)||!validOptional(source.spellAttackOverride,-9999,9999))
    return {ok:false,error:"Проверьте спасбросок и бонус атаки заклинаниями."};
  if(Array.isArray(source.spells)&&source.spells.some(item=>!validOptional(item?.manaCost,0,9999)))
    return {ok:false,error:"Стоимость заклинания должна быть целым числом от 0 до 9999."};
  const spells: Spell[] = Array.isArray(source.spells)
    ? source.spells.map((entry) => {
        const item = (entry ?? {}) as Record<string, unknown>;

        return {
          name: asString(item.name, NAME_LIMIT),
          manaCost: typeof item.manaCost==="number"?item.manaCost:null,
          level: asInt(item.level, 0, 0, 9),
          school: asString(item.school, 40),
          castingTime: asString(item.castingTime, 40),
          range: asString(item.range, 40),
          components: asString(item.components, 40),
          duration: asString(item.duration, 60),
          description: asString(item.description, SPELL_DESCRIPTION_LIMIT),
        };
      })
    : [];

  const slotsSource = (source.spellSlots ?? {}) as Record<string, unknown>;
  const spellSlots: Record<string, number> = {};

  for (const level of SPELL_LEVELS) {
    if (level === 0) {
      continue;
    }

    spellSlots[String(level)] = asInt(slotsSource[String(level)], 0, 0, 20);
  }

  const coinsSource = (source.coins ?? {}) as Record<string, unknown>;
  const coins: Coins = {
    cp: asInt(coinsSource.cp, 0, 0, 9_999_999),
    sp: asInt(coinsSource.sp, 0, 0, 9_999_999),
    ep: asInt(coinsSource.ep, 0, 0, 9_999_999),
    gp: asInt(coinsSource.gp, 0, 0, 9_999_999),
    pp: asInt(coinsSource.pp, 0, 0, 9_999_999),
  };

  const portraitSource = typeof source.portraitUrl === "string" ? source.portraitUrl : "";

  if (portraitSource.length > MAX_PORTRAIT_LENGTH) {
    return { ok: false, error: "Изображение слишком большое. Попробуйте другую картинку." };
  }

  return {
    ok: true,
    value: {
      kind: source.kind === "NPC" ? "NPC" : "PC",
      shareSheet:source.isHidden===false && source.shareSheet===true,
      spellDcOverride:typeof source.spellDcOverride==="number"?source.spellDcOverride:null,
      spellAttackOverride:typeof source.spellAttackOverride==="number"?source.spellAttackOverride:null,
      isHidden: source.isHidden !== false,
      publicName: asString(source.publicName,80).trim(),
      publicBio: asString(source.publicBio,TEXT_LIMIT).trim(),
      usesMagic:source.usesMagic === true,
      manaMax:asInt(source.manaMax,0,0,9999),
      mana:asInt(source.mana,0,0,9999),
      name,
      age: asString(source.age, 40),
      race: asString(source.race, 60),
      charClass: asString(source.charClass, 60),
      subclass: asString(source.subclass, 60),
      level: asInt(source.level, 1, 1, 20),
      background: asString(source.background, 80),
      alignment: asString(source.alignment, 60),
      experience: asInt(source.experience, 0, 0, 999_999),
      portraitUrl: portraitSource.startsWith("data:image/") ? portraitSource : "",
      bio: asString(source.bio, TEXT_LIMIT),
      abilities,
      saveProfs,
      skillProfs,
      hpMax: asInt(source.hpMax, 0, 0, 9999),
      hpCurrent: asInt(source.hpCurrent, 0, 0, 9999),
      hpTemp: asInt(source.hpTemp, 0, 0, 9999),
      hitDice: asString(source.hitDice, 20),
      ac: asInt(source.ac, 10, 0, 99),
      speed: asInt(source.speed, 30, 0, 999),
      darkvision: asInt(source.darkvision, 0, 0, 999),
      inspiration: source.inspiration === true,
      exhaustion: asInt(source.exhaustion, 0, 0, 6),
      conditions: Array.isArray(source.conditions)
        ? source.conditions
            .filter((entry): entry is string => typeof entry === "string")
            .filter(Boolean)
        : [],
      spellAbility: [...ABILITY_KEYS, "none"].includes(source.spellAbility as string)
        ? (source.spellAbility as AbilityKey | "none")
        : "none",
      attacks,
      spells,
      spellSlots,
      coins,
      features: asString(source.features, TEXT_LIMIT),
      traits: asString(source.traits, TEXT_LIMIT),
      equipment: asString(source.equipment, TEXT_LIMIT),
      notes: asString(source.notes, TEXT_LIMIT),
      backstory: asString(source.backstory, TEXT_LIMIT),
      appearance: asString(source.appearance, TEXT_LIMIT),
    },
  };
}

export function characterToInput(character: {
  kind: EntityKind;
  isHidden: boolean;
  shareSheet: boolean;
  spellDcOverride: number | null;
  spellAttackOverride: number | null;
  publicName: string;
  publicBio: string;
  usesMagic: boolean;
  manaMax: number;
  mana: number;
  name: string;
  age: string;
  race: string;
  charClass: string;
  subclass: string;
  level: number;
  background: string;
  alignment: string;
  experience: number;
  portraitUrl: string;
  bio: string;
  abilities: Abilities;
  saveProfs: AbilityKey[];
  skillProfs: SkillRanks;
  hpMax: number;
  hpCurrent: number;
  hpTemp: number;
  hitDice: string;
  ac: number;
  speed: number;
  darkvision: number;
  inspiration: boolean;
  exhaustion: number;
  conditions: string[];
  spellAbility: AbilityKey | "none";
  attacks: Attack[];
  spells: Spell[];
  spellSlots: Record<string, number>;
  coins: Coins;
  features: string;
  traits: string;
  equipment: string;
  notes: string;
  backstory: string;
  appearance: string;
}): CharacterInput {
  return {
    kind: character.kind,
    isHidden: character.isHidden, shareSheet:character.shareSheet,
    spellDcOverride:character.spellDcOverride, spellAttackOverride:character.spellAttackOverride,
    publicName:character.publicName, publicBio:character.publicBio,
    usesMagic:character.usesMagic, mana:character.mana, manaMax:character.manaMax,
    name: character.name,
    age: character.age,
    race: character.race,
    charClass: character.charClass,
    subclass: character.subclass,
    level: character.level,
    background: character.background,
    alignment: character.alignment,
    experience: character.experience,
    portraitUrl: character.portraitUrl,
    bio: character.bio,
    abilities: character.abilities,
    saveProfs: character.saveProfs,
    skillProfs: character.skillProfs,
    hpMax: character.hpMax,
    hpCurrent: character.hpCurrent,
    hpTemp: character.hpTemp,
    hitDice: character.hitDice,
    ac: character.ac,
    speed: character.speed,
    darkvision: character.darkvision,
    inspiration: character.inspiration,
    exhaustion: character.exhaustion,
    conditions: character.conditions,
    spellAbility: character.spellAbility,
    attacks: character.attacks,
    spells: character.spells,
    spellSlots: character.spellSlots,
    coins: character.coins,
    features: character.features,
    traits: character.traits,
    equipment: character.equipment,
    notes: character.notes,
    backstory: character.backstory,
    appearance: character.appearance,
  };
}
