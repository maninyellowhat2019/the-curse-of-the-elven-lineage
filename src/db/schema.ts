import {titlePrefix} from "../lib/world-prefix";
import type { Counter, OpenField } from "../lib/resources";
import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  date,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  type AnyPgColumn,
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
}).enableRLS();

export const campaigns = pgTable("campaigns", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}).enableRLS();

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
).enableRLS();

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
).enableRLS();

/** Shared rate limits across Vercel functions. Keys contain no raw email or IP. */
export const authRateLimits = pgTable("auth_rate_limits", {
  key: text("key").primaryKey(),
  attempts: integer("attempts").notNull(),
  clearedThrough: integer("cleared_through").notNull().default(0),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
}, (table) => [index("auth_rate_limits_expires_idx").on(table.expiresAt)]).enableRLS();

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
    isHidden: boolean("is_hidden").notNull().default(true),
    draftStep: integer("draft_step").notNull().default(0),
    publicName: text("public_name").notNull().default(""),
    publicBio: text("public_bio").notNull().default(""),
    shareSheet: boolean("share_sheet").notNull().default(false),
    spellDcOverride: integer("spell_dc_override"),
    spellAttackOverride: integer("spell_attack_override"),
    openFields: jsonb("open_fields").$type<OpenField[]>().notNull().default([]),
    usesMagic: boolean("uses_magic").notNull().default(false),
    manaMax: integer("mana_max").notNull().default(0),
    mana: integer("mana").notNull().default(0),
    counters: jsonb("counters").$type<Counter[]>().notNull().default([]),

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

    isActive: boolean("is_active").notNull().default(false),
    revision: integer("revision").notNull().default(0),
    concentration: text("concentration").notNull().default(""),
    deathSuccesses: integer("death_successes").notNull().default(0),
    deathFailures: integer("death_failures").notNull().default(0),
    hitDiceSpent: integer("hit_dice_spent").notNull().default(0),
    spellSlotsUsed: jsonb("spell_slots_used").$type<Record<string, number>>().notNull().default({}),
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
    uniqueIndex("characters_active_pc_idx").on(table.campaignId, table.ownerId).where(sql`${table.isActive} and ${table.kind} = 'PC'`),
  ],
).enableRLS();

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
    revision: integer("revision").notNull().default(0),
  },
  (table) => [
    index("items_campaign_idx").on(table.campaignId),
    index("items_author_idx").on(table.createdBy),
    index("items_owner_character_idx").on(table.ownerCharacterId),
  ],
).enableRLS();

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
    revision: integer("revision").notNull().default(0),
  },
  (table) => [
    index("notes_campaign_idx").on(table.campaignId),
    index("notes_author_idx").on(table.createdBy),
    index("notes_campaign_public_idx").on(table.campaignId, table.isPublic),
  ],
).enableRLS();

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
    revision: integer("revision").notNull().default(0),

    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("meetings_campaign_idx").on(table.campaignId),
    index("meetings_date_idx").on(table.meetingDate),
    index("meetings_author_idx").on(table.createdBy),
  ],
).enableRLS();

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
    reopened: boolean("reopened").notNull().default(false),
    assigneeUnread: boolean("assignee_unread").notNull().default(true),
    authorUnread: boolean("author_unread").notNull().default(false),
    revision: integer("revision").notNull().default(0),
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
).enableRLS();

export type GameRequest = typeof requests.$inferSelect;

/** Тип статьи о мире. */
export type WorldArticleType =
  | "RACE"
  | "STATE"
  | "LOCATION"
  | "DEITY"
  | "HISTORY"
  | "CHARACTER"
  | "BESTIARY";

/** Публичная статья, черновик (автор и мастер) или секрет (только мастер). */
export type WorldVisibility = "PUBLIC" | "DRAFT" | "SECRET";

/** Вид связи между статьями о мире. */
export type WorldRelationKind = "DEITY" | "HABITAT" | "RELATED";

export const worldArticles = pgTable(
  "world_articles",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    campaignId: uuid("campaign_id")
      .notNull()
      .references(() => campaigns.id, { onDelete: "cascade" }),
    /** Автор статьи. Удалять и менять видимость может он или мастер. */
    createdBy: uuid("created_by")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),

    type: text("type").$type<WorldArticleType>().notNull().default("RACE"),
    title: text("title").notNull(),
    summary: text("summary").notNull().default(""),
    body: text("body").notNull().default(""),
    inlineLinks: jsonb("inline_links").$type<Record<string, string>>().notNull().default({}),
    visibility: text("visibility").$type<WorldVisibility>().notNull().default("DRAFT"),

    /** Родитель в иерархии: раса → государство → город/локация. */
    parentId: uuid("parent_id").references((): AnyPgColumn => worldArticles.id, {
      onDelete: "restrict",
    }),
    /** Раса, к которой относится статья. У государства и бога совпадает с родителем. */
    raceId: uuid("race_id").references((): AnyPgColumn => worldArticles.id, {
      onDelete: "set null",
    }),

    /** Первая картинка — обложка, она же хранится отдельно для списка. */
    coverUrl: text("cover_url").notNull().default(""),
    images: jsonb("images").$type<string[]>().notNull().default([]),

    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("world_articles_campaign_idx").on(table.campaignId),
    index("world_articles_title_prefix_idx").on(table.campaignId,titlePrefix(table.title)),
    index("world_articles_author_idx").on(table.createdBy),
    index("world_articles_parent_idx").on(table.parentId),
    index("world_articles_race_idx").on(table.raceId),
    index("world_articles_type_idx").on(table.type),
    check("world_articles_type_check", sql`${table.type} in ('RACE', 'STATE', 'LOCATION', 'DEITY', 'HISTORY', 'CHARACTER', 'BESTIARY')`),
    index("world_articles_visibility_idx").on(table.visibility),
  ],
).enableRLS();

export type WorldArticle = typeof worldArticles.$inferSelect;

/** Связи статьи с другими статьями: боги, места обитания, связанные статьи. */
export const worldRelations = pgTable(
  "world_relations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    sourceId: uuid("source_id")
      .notNull()
      .references(() => worldArticles.id, { onDelete: "cascade" }),
    targetId: uuid("target_id")
      .notNull()
      .references(() => worldArticles.id, { onDelete: "cascade" }),
    kind: text("kind").$type<WorldRelationKind>().notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("world_relations_source_idx").on(table.sourceId),
    index("world_relations_target_idx").on(table.targetId),
    uniqueIndex("world_relations_pair_idx").on(table.sourceId, table.targetId, table.kind),
  ],
).enableRLS();

export type WorldRelation = typeof worldRelations.$inferSelect;

/** Ссылки статьи на карточки персонажей. */
export const worldCharacterLinks = pgTable(
  "world_character_links",
  {
    articleId: uuid("article_id")
      .notNull()
      .references(() => worldArticles.id, { onDelete: "cascade" }),
    characterId: uuid("character_id")
      .notNull()
      .references(() => characters.id, { onDelete: "cascade" }),
  },
  (table) => [
    primaryKey({ columns: [table.articleId, table.characterId] }),
    index("world_character_links_character_idx").on(table.characterId),
  ],
).enableRLS();

/** Ссылки статьи на предметы. */
export const worldItemLinks = pgTable(
  "world_item_links",
  {
    articleId: uuid("article_id")
      .notNull()
      .references(() => worldArticles.id, { onDelete: "cascade" }),
    itemId: uuid("item_id")
      .notNull()
      .references(() => items.id, { onDelete: "cascade" }),
  },
  (table) => [
    primaryKey({ columns: [table.articleId, table.itemId] }),
    index("world_item_links_item_idx").on(table.itemId),
  ],
).enableRLS();

/** Справочник тегов мира. Ведёт мастер, выбирают все участники. */
export const worldTags = pgTable(
  "world_tags",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    campaignId: uuid("campaign_id")
      .notNull()
      .references(() => campaigns.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("world_tags_campaign_idx").on(table.campaignId),
    uniqueIndex("world_tags_campaign_name_idx").on(table.campaignId, table.name),
  ],
).enableRLS();

export type WorldTag = typeof worldTags.$inferSelect;

export const worldArticleTags = pgTable(
  "world_article_tags",
  {
    articleId: uuid("article_id")
      .notNull()
      .references(() => worldArticles.id, { onDelete: "cascade" }),
    tagId: uuid("tag_id")
      .notNull()
      .references(() => worldTags.id, { onDelete: "cascade" }),
  },
  (table) => [
    primaryKey({ columns: [table.articleId, table.tagId] }),
    index("world_article_tags_tag_idx").on(table.tagId),
  ],
).enableRLS();

/** Избранные заметки — личная настройка, не влияет на авторство и видимость. */
export const noteFavorites = pgTable("note_favorites", {
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  noteId: uuid("note_id").notNull().references(() => notes.id, { onDelete: "cascade" }),
}, (t) => [primaryKey({ columns: [t.userId, t.noteId] }), index("note_favorites_note_idx").on(t.noteId)]).enableRLS();

export const meetingWorldLinks = pgTable("meeting_world_links", {
  meetingId: uuid("meeting_id").notNull().references(() => meetings.id, { onDelete: "cascade" }),
  articleId: uuid("article_id").notNull().references(() => worldArticles.id, { onDelete: "cascade" }),
}, (t) => [primaryKey({ columns: [t.meetingId, t.articleId] }), index("meeting_world_article_idx").on(t.articleId)]).enableRLS();

export const meetingCharacterLinks = pgTable("meeting_character_links", {
  meetingId: uuid("meeting_id").notNull().references(() => meetings.id, { onDelete: "cascade" }),
  characterId: uuid("character_id").notNull().references(() => characters.id, { onDelete: "cascade" }),
}, (t) => [primaryKey({ columns: [t.meetingId, t.characterId] }), index("meeting_character_character_idx").on(t.characterId)]).enableRLS();

export const meetingItemLinks = pgTable("meeting_item_links", {
  meetingId: uuid("meeting_id").notNull().references(() => meetings.id, { onDelete: "cascade" }),
  itemId: uuid("item_id").notNull().references(() => items.id, { onDelete: "cascade" }),
}, (t) => [primaryKey({ columns: [t.meetingId, t.itemId] }), index("meeting_item_item_idx").on(t.itemId)]).enableRLS();
