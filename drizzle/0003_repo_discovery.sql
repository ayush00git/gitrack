ALTER TABLE "sync_states" ADD COLUMN "discovered_at" timestamp with time zone;
--> statement-breakpoint
-- Existing accounts choose their repos first, and start with the last three months like new ones.
UPDATE "sync_states" SET "history_since" = date_trunc('second', now() - interval '3 months'), "last_attempt_at" = NULL;
