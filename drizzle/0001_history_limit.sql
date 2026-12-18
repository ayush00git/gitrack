ALTER TABLE "sync_states" ADD COLUMN "history_since" timestamp with time zone;
--> statement-breakpoint
-- Existing accounts get the same default as new ones. Older rows stay stored, but hidden until asked for.
UPDATE "sync_states" SET "history_since" = date_trunc('second', now() - interval '3 months') WHERE "last_synced_at" IS NOT NULL;
