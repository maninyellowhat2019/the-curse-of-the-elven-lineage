CREATE TABLE "meeting_character_links" (
	"meeting_id" uuid NOT NULL,
	"character_id" uuid NOT NULL,
	CONSTRAINT "meeting_character_links_meeting_id_character_id_pk" PRIMARY KEY("meeting_id","character_id")
);
--> statement-breakpoint
ALTER TABLE "meeting_character_links" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "meeting_item_links" (
	"meeting_id" uuid NOT NULL,
	"item_id" uuid NOT NULL,
	CONSTRAINT "meeting_item_links_meeting_id_item_id_pk" PRIMARY KEY("meeting_id","item_id")
);
--> statement-breakpoint
ALTER TABLE "meeting_item_links" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "meeting_world_links" (
	"meeting_id" uuid NOT NULL,
	"article_id" uuid NOT NULL,
	CONSTRAINT "meeting_world_links_meeting_id_article_id_pk" PRIMARY KEY("meeting_id","article_id")
);
--> statement-breakpoint
ALTER TABLE "meeting_world_links" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "note_favorites" (
	"user_id" uuid NOT NULL,
	"note_id" uuid NOT NULL,
	CONSTRAINT "note_favorites_user_id_note_id_pk" PRIMARY KEY("user_id","note_id")
);
--> statement-breakpoint
ALTER TABLE "note_favorites" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "characters" ADD COLUMN "is_active" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "characters" ADD COLUMN "revision" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "characters" ADD COLUMN "concentration" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "characters" ADD COLUMN "death_successes" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "characters" ADD COLUMN "death_failures" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "characters" ADD COLUMN "hit_dice_spent" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "characters" ADD COLUMN "spell_slots_used" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "requests" ADD COLUMN "assignee_unread" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "requests" ADD COLUMN "author_unread" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "requests" ADD COLUMN "revision" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "world_articles" ADD COLUMN "inline_links" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "meeting_character_links" ADD CONSTRAINT "meeting_character_links_meeting_id_meetings_id_fk" FOREIGN KEY ("meeting_id") REFERENCES "public"."meetings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "meeting_character_links" ADD CONSTRAINT "meeting_character_links_character_id_characters_id_fk" FOREIGN KEY ("character_id") REFERENCES "public"."characters"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "meeting_item_links" ADD CONSTRAINT "meeting_item_links_meeting_id_meetings_id_fk" FOREIGN KEY ("meeting_id") REFERENCES "public"."meetings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "meeting_item_links" ADD CONSTRAINT "meeting_item_links_item_id_items_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."items"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "meeting_world_links" ADD CONSTRAINT "meeting_world_links_meeting_id_meetings_id_fk" FOREIGN KEY ("meeting_id") REFERENCES "public"."meetings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "meeting_world_links" ADD CONSTRAINT "meeting_world_links_article_id_world_articles_id_fk" FOREIGN KEY ("article_id") REFERENCES "public"."world_articles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "note_favorites" ADD CONSTRAINT "note_favorites_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "note_favorites" ADD CONSTRAINT "note_favorites_note_id_notes_id_fk" FOREIGN KEY ("note_id") REFERENCES "public"."notes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "meeting_character_character_idx" ON "meeting_character_links" USING btree ("character_id");--> statement-breakpoint
CREATE INDEX "meeting_item_item_idx" ON "meeting_item_links" USING btree ("item_id");--> statement-breakpoint
CREATE INDEX "meeting_world_article_idx" ON "meeting_world_links" USING btree ("article_id");--> statement-breakpoint
CREATE INDEX "note_favorites_note_idx" ON "note_favorites" USING btree ("note_id");--> statement-breakpoint
CREATE UNIQUE INDEX "characters_active_pc_idx" ON "characters" USING btree ("campaign_id","owner_id") WHERE "characters"."is_active" and "characters"."kind" = 'PC';
--> statement-breakpoint
UPDATE "requests" SET "assignee_unread" = false WHERE "status" = 'DONE';
