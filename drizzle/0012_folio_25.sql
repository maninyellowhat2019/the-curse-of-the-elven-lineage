ALTER TABLE "characters" ADD COLUMN "share_sheet" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "characters" ADD COLUMN "spell_dc_override" integer;--> statement-breakpoint
ALTER TABLE "characters" ADD COLUMN "spell_attack_override" integer;