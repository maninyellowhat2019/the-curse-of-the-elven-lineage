CREATE TABLE "world_article_tags" (
	"article_id" uuid NOT NULL,
	"tag_id" uuid NOT NULL,
	CONSTRAINT "world_article_tags_article_id_tag_id_pk" PRIMARY KEY("article_id","tag_id")
);
--> statement-breakpoint
CREATE TABLE "world_articles" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"campaign_id" uuid NOT NULL,
	"created_by" uuid NOT NULL,
	"type" text DEFAULT 'RACE' NOT NULL,
	"title" text NOT NULL,
	"summary" text DEFAULT '' NOT NULL,
	"body" text DEFAULT '' NOT NULL,
	"visibility" text DEFAULT 'DRAFT' NOT NULL,
	"parent_id" uuid,
	"race_id" uuid,
	"cover_url" text DEFAULT '' NOT NULL,
	"images" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "world_character_links" (
	"article_id" uuid NOT NULL,
	"character_id" uuid NOT NULL,
	CONSTRAINT "world_character_links_article_id_character_id_pk" PRIMARY KEY("article_id","character_id")
);
--> statement-breakpoint
CREATE TABLE "world_item_links" (
	"article_id" uuid NOT NULL,
	"item_id" uuid NOT NULL,
	CONSTRAINT "world_item_links_article_id_item_id_pk" PRIMARY KEY("article_id","item_id")
);
--> statement-breakpoint
CREATE TABLE "world_relations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"source_id" uuid NOT NULL,
	"target_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "world_tags" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"campaign_id" uuid NOT NULL,
	"name" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "world_article_tags" ADD CONSTRAINT "world_article_tags_article_id_world_articles_id_fk" FOREIGN KEY ("article_id") REFERENCES "public"."world_articles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "world_article_tags" ADD CONSTRAINT "world_article_tags_tag_id_world_tags_id_fk" FOREIGN KEY ("tag_id") REFERENCES "public"."world_tags"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "world_articles" ADD CONSTRAINT "world_articles_campaign_id_campaigns_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "public"."campaigns"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "world_articles" ADD CONSTRAINT "world_articles_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "world_articles" ADD CONSTRAINT "world_articles_parent_id_world_articles_id_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."world_articles"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "world_articles" ADD CONSTRAINT "world_articles_race_id_world_articles_id_fk" FOREIGN KEY ("race_id") REFERENCES "public"."world_articles"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "world_character_links" ADD CONSTRAINT "world_character_links_article_id_world_articles_id_fk" FOREIGN KEY ("article_id") REFERENCES "public"."world_articles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "world_character_links" ADD CONSTRAINT "world_character_links_character_id_characters_id_fk" FOREIGN KEY ("character_id") REFERENCES "public"."characters"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "world_item_links" ADD CONSTRAINT "world_item_links_article_id_world_articles_id_fk" FOREIGN KEY ("article_id") REFERENCES "public"."world_articles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "world_item_links" ADD CONSTRAINT "world_item_links_item_id_items_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."items"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "world_relations" ADD CONSTRAINT "world_relations_source_id_world_articles_id_fk" FOREIGN KEY ("source_id") REFERENCES "public"."world_articles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "world_relations" ADD CONSTRAINT "world_relations_target_id_world_articles_id_fk" FOREIGN KEY ("target_id") REFERENCES "public"."world_articles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "world_tags" ADD CONSTRAINT "world_tags_campaign_id_campaigns_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "public"."campaigns"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "world_article_tags_tag_idx" ON "world_article_tags" USING btree ("tag_id");--> statement-breakpoint
CREATE INDEX "world_articles_campaign_idx" ON "world_articles" USING btree ("campaign_id");--> statement-breakpoint
CREATE INDEX "world_articles_author_idx" ON "world_articles" USING btree ("created_by");--> statement-breakpoint
CREATE INDEX "world_articles_parent_idx" ON "world_articles" USING btree ("parent_id");--> statement-breakpoint
CREATE INDEX "world_articles_race_idx" ON "world_articles" USING btree ("race_id");--> statement-breakpoint
CREATE INDEX "world_articles_type_idx" ON "world_articles" USING btree ("type");--> statement-breakpoint
CREATE INDEX "world_articles_visibility_idx" ON "world_articles" USING btree ("visibility");--> statement-breakpoint
CREATE INDEX "world_character_links_character_idx" ON "world_character_links" USING btree ("character_id");--> statement-breakpoint
CREATE INDEX "world_item_links_item_idx" ON "world_item_links" USING btree ("item_id");--> statement-breakpoint
CREATE INDEX "world_relations_source_idx" ON "world_relations" USING btree ("source_id");--> statement-breakpoint
CREATE INDEX "world_relations_target_idx" ON "world_relations" USING btree ("target_id");--> statement-breakpoint
CREATE UNIQUE INDEX "world_relations_pair_idx" ON "world_relations" USING btree ("source_id","target_id","kind");--> statement-breakpoint
CREATE INDEX "world_tags_campaign_idx" ON "world_tags" USING btree ("campaign_id");--> statement-breakpoint
CREATE UNIQUE INDEX "world_tags_campaign_name_idx" ON "world_tags" USING btree ("campaign_id","name");