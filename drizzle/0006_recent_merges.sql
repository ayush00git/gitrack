ALTER TABLE "repos" ADD COLUMN "recent_merges" jsonb DEFAULT '[]'::jsonb NOT NULL;
--> statement-breakpoint
-- They come with the next scan, so make it due now.
UPDATE "sync_states" SET "discovered_at" = NULL, "last_attempt_at" = NULL;
