CREATE TABLE "auth_rate_limits" (
  "key" text PRIMARY KEY NOT NULL,
  "attempts" integer NOT NULL,
  "expires_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "auth_rate_limits" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE INDEX "auth_rate_limits_expires_idx" ON "auth_rate_limits" USING btree ("expires_at");
--> statement-breakpoint
ALTER TABLE "meetings" ADD COLUMN "revision" integer DEFAULT 0 NOT NULL;
--> statement-breakpoint
UPDATE "world_articles" SET "type" = 'LOCATION' WHERE "type" = 'SETTLEMENT';
--> statement-breakpoint
UPDATE "world_articles" SET "type" = 'HISTORY' WHERE "type" = 'LEGEND';
--> statement-breakpoint
ALTER TABLE "world_articles" ADD CONSTRAINT "world_articles_type_check" CHECK ("type" in ('RACE', 'STATE', 'LOCATION', 'DEITY', 'HISTORY', 'CHARACTER', 'BESTIARY'));
