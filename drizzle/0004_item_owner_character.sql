ALTER TABLE "items" ADD COLUMN "owner_character_id" uuid;--> statement-breakpoint
ALTER TABLE "items" ADD CONSTRAINT "items_owner_character_id_characters_id_fk" FOREIGN KEY ("owner_character_id") REFERENCES "public"."characters"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "items_owner_character_idx" ON "items" USING btree ("owner_character_id");