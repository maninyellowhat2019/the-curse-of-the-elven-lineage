import {
  boolean,
  date,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import type {
  Abilities,
  AbilityKey,
  Attack,
  CoinKey,
  Coins,
  EntityKind,
  ItemKind,
  ItemRarity,
  SkillRanks,
  Spell,
} from "../lib/dnd";

/** Роль участника кампании. Мастер видит и редактирует всё, игрок — только публичное. */
export type Role = "PLAYER" | "DM";

export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  displayName: text("display_name").notNull(),
  avatarUrl: text("avatar_url"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const campaigns = pgTable("campaigns", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const memberships = pgTable(
  "memberships",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    campaignId: uuid("campaign_id")
      .notNull()
      .references(() => campaigns.id, { onDelete: "cascade" }),
    role: text("role").$type<Role>().notNull().default("PLAYER"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.userId, table.campaignId] })],
);

export const sessions = pgTable(
  "sessions",
  {
    /** sha256 от токена из cookie — сам токен в базе не хранится. */
    id: text("id").primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("sessions_user_id_idx").on(table.userId)],
);

export const characters = pgTable(
  "characters",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    campaignId: uuid("campaign_id")
      .notNull()
      .references(() => campaigns.id, { onDelete: "cascade" }),
    ownerId: uuid("owner_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    kind: text("kind").$type<EntityKind>().notNull().default("PC"),
    /** Скрыт от всех, кроме владельца. */
    isHidden: boolean("is_hidden").notNull().default(false),

    name: text("name").notNull(),
    age: text("age").notNull().default(""),
    race: text("race").notNull().default(""),
    charClass: text("char_class").notNull().default(""),
    subclass: text("subclass").notNull().default(""),
    level: integer("level").notNull().default(1),
    background: text("background").notNull().default(""),
    alignment: text("alignment").notNull().default(""),
    experience: integer("experience").notNull().default(0),
    portraitUrl: text("portrait_url").notNull().default(""),
    bio: text("bio").notNull().default(""),

    abilities: jsonb("abilities").$type<Abilities>().notNull(),
    saveProfs: jsonb("save_profs").$type<AbilityKey[]>().notNull(),
    skillProfs: jsonb("skill_profs").$type<SkillRanks>().notNull(),

    hpMax: integer("hp_max").notNull().default(0),
    hpCurrent: integer("hp_current").notNull().default(0),
    hpTemp: integer("hp_temp").notNull().default(0),
    hitDice: text("hit_dice").notNull().default(""),
    ac: integer("ac").notNull().default(10),
    speed: integer("speed").notNull().default(30),
    darkvision: integer("darkvision").notNull().default(0),
    inspiration: boolean("inspiration").notNull().default(false),
    exhaustion: integer("exhaustion").notNull().default(0),
    conditions: jsonb("conditions").$type<string[]>().notNull(),

    spellAbility: text("spell_ability").$type<AbilityKey | "none">().notNull().default("none"),
    attacks: jsonb("attacks").$type<Attack[]>().notNull(),
    spells: jsonb("spells").$type<Spell[]>().notNull(),
    spellSlots: jsonb("spell_slots").$type<Record<string, number>>().notNull(),
    coins: jsonb("coins").$type<Coins>().notNull(),

    features: text("features").notNull().default(""),
    traits: text("traits").notNull().default(""),
    equipment: text("equipment").notNull().default(""),
    notes: text("notes").notNull().default(""),
    backstory: text("backstory").notNull().default(""),
    appearance: text("appearance").notNull().default(""),

    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("characters_campaign_idx").on(table.campaignId),
    index("characters_owner_idx").on(table.ownerId),
  ],
);

export type User = typeof users.$inferSelect;
export type Campaign = typeof campaigns.$inferSelect;
export type Membership = typeof memberships.$inferSelect;
export type Character = typeof characters.$inferSelect;

export const items = pgTable(
  "items",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    campaignId: uuid("campaign_id")
      .notNull()
      .references(() => campaigns.id, { onDelete: "cascade" }),
    /** Автор карточки: он и мастер могут её править. */
    createdBy: uuid("created_by")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),

    name: text("name").notNull(),
    kind: text("kind").$type<ItemKind>().notNull().default("misc"),
    rarity: text("rarity").$type<ItemRarity>().notNull().default("common"),
    /** Свойства, эффекты и правила предмета. */
    properties: text("properties").notNull().default(""),
    description: text("description").notNull().default(""),
    weight: integer("weight").notNull().default(0),
    priceAmount: integer("price_amount").notNull().default(0),
    priceCoin: text("price_coin").$type<CoinKey>().notNull().default("gp"),
    portraitUrl: text("portrait_url").notNull().default(""),
    /** Владелец-персонаж. Пусто — владелец не указан. При удалении персонажа очищается. */
    ownerCharacterId: uuid("owner_character_id").references(() => characters.id, {
      onDelete: "set null",
    }),

    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("items_campaign_idx").on(table.campaignId),
    index("items_author_idx").on(table.createdBy),
    index("items_owner_character_idx").on(table.ownerCharacterId),
  ],
);

export type Item = typeof items.$inferSelect;

export const notes = pgTable(
  "notes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    campaignId: uuid("campaign_id")
      .notNull()
      .references(() => campaigns.id, { onDelete: "cascade" }),
    /** Создатель и владелец заметки. Только он видит личную и может её менять. */
    createdBy: uuid("created_by")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),

    title: text("title").notNull(),
    body: text("body").notNull().default(""),
    /** Публичная заметка видна всей кампании, личная — только создателю. */
    isPublic: boolean("is_public").notNull().default(false),

    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("notes_campaign_idx").on(table.campaignId),
    index("notes_author_idx").on(table.createdBy),
    index("notes_campaign_public_idx").on(table.campaignId, table.isPublic),
  ],
);

export type Note = typeof notes.$inferSelect;

/** Статус запроса между участниками кампании. */
export type RequestStatus = "PENDING" | "DONE";

export const meetings = pgTable(
  "meetings",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    campaignId: uuid("campaign_id")
      .notNull()
      .references(() => campaigns.id, { onDelete: "cascade" }),
    /** Автор записи: он и мастер могут менять дату и удалять встречу. */
    createdBy: uuid("created_by")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),

    /** Дата прошедшей игры, формат YYYY-MM-DD (без времени). */
    meetingDate: date("meeting_date").notNull(),
    /** Сюжет прошедшей игры. Заполнять и править может любой участник кампании. */
    summary: text("summary").notNull().default(""),

    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("meetings_campaign_idx").on(table.campaignId),
    index("meetings_date_idx").on(table.meetingDate),
    index("meetings_author_idx").on(table.createdBy),
  ],
);

export type Meeting = typeof meetings.$inferSelect;

export const requests = pgTable(
  "requests",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    campaignId: uuid("campaign_id")
      .notNull()
      .references(() => campaigns.id, { onDelete: "cascade" }),
    /** Встреча, в рамках которой возник запрос. Удалить встречу с запросами нельзя. */
    meetingId: uuid("meeting_id")
      .notNull()
      .references(() => meetings.id, { onDelete: "restrict" }),
    /** Создатель запроса. Только он может удалить запрос. */
    createdBy: uuid("created_by")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** Адресат: отвечает на запрос и меняет статус. Не может быть создателем. */
    assignedTo: uuid("assigned_to")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),

    title: text("title").notNull(),
    body: text("body").notNull().default(""),
    /** Публичный запрос виден всем; личный — создателю и адресату. */
    isPublic: boolean("is_public").notNull().default(false),
    status: text("status").$type<RequestStatus>().notNull().default("PENDING"),
    /** Ответ адресата. Один текст, его можно изменить. */
    answer: text("answer").notNull().default(""),
    answeredAt: timestamp("answered_at", { withTimezone: true }),

    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("requests_campaign_idx").on(table.campaignId),
    index("requests_meeting_idx").on(table.meetingId),
    index("requests_author_idx").on(table.createdBy),
    index("requests_assignee_idx").on(table.assignedTo),
    index("requests_status_idx").on(table.status),
  ],
);

export type GameRequest = typeof requests.$inferSelect;
