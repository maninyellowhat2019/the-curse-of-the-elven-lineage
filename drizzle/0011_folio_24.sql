ALTER TABLE "characters" ALTER COLUMN "is_hidden" SET DEFAULT true;--> statement-breakpoint
ALTER TABLE "characters" ADD COLUMN "draft_step" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "characters" ADD COLUMN "public_name" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "characters" ADD COLUMN "public_bio" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "characters" ADD COLUMN "open_fields" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "characters" ADD COLUMN "uses_magic" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "characters" ADD COLUMN "mana_max" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "characters" ADD COLUMN "mana" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "characters" ADD COLUMN "counters" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "requests" ADD COLUMN "reopened" boolean DEFAULT false NOT NULL;
--> statement-breakpoint
-- Never copy a private biography or convert slots to mana.
UPDATE characters
SET open_fields = CASE WHEN NOT is_hidden AND portrait_url <> '' THEN '["portrait"]'::jsonb ELSE '[]'::jsonb END,
    uses_magic = spell_ability <> 'none' OR concentration <> ''
      OR jsonb_path_exists(spells, '$[*] ? (@.name != "")')
      OR jsonb_path_exists(spell_slots, '$.* ? (@ > 0)')
      OR jsonb_path_exists(spell_slots_used, '$.* ? (@ > 0)');
