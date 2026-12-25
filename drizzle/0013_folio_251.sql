ALTER TABLE "campaigns" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "characters" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "items" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "meetings" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "memberships" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "notes" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "requests" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "sessions" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "users" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "world_article_tags" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "world_articles" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "world_character_links" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "world_item_links" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "world_relations" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "world_tags" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "auth_rate_limits" ADD COLUMN "cleared_through" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "items" ADD COLUMN "revision" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "notes" ADD COLUMN "revision" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
CREATE INDEX "world_articles_title_prefix_idx" ON "world_articles" USING btree ("campaign_id",regexp_replace(translate(left(btrim("title"), 3),
    'ABCDEFGHIJKLMNOPQRSTUVWXYZАБВГДЕЁЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯKſ',
    'abcdefghijklmnopqrstuvwxyzабвгдеёжзийклмнопрстуфхцчшщъыьэюяks') collate "C",
    '[^a-zа-яё0-9]', '?', 'g'));--> statement-breakpoint
-- The Next.js server uses a direct owner connection and its own sessions.
-- Limit the change to Folio. Do not change Storage or unrelated public tables.
DO $folio$
DECLARE
  target text;
  client_role text;
BEGIN
  FOREACH target IN ARRAY ARRAY['auth_rate_limits', 'campaigns', 'characters', 'items', 'meeting_character_links', 'meeting_item_links', 'meeting_world_links', 'meetings', 'memberships', 'note_favorites', 'notes', 'requests', 'sessions', 'users', 'world_article_tags', 'world_articles', 'world_character_links', 'world_item_links', 'world_relations', 'world_tags']
  LOOP
    EXECUTE format('REVOKE ALL PRIVILEGES ON TABLE public.%I FROM PUBLIC', target);
    FOR client_role IN SELECT rolname FROM pg_roles WHERE rolname IN ('anon','authenticated')
    LOOP
      EXECUTE format('REVOKE ALL PRIVILEGES ON TABLE public.%I FROM %I', target, client_role);
    END LOOP;
  END LOOP;
END
$folio$;
