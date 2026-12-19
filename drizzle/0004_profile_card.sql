CREATE TABLE "cards" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"is_enabled" boolean DEFAULT false NOT NULL,
	"includes_own_repos" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
ALTER TABLE "repos" ADD COLUMN "last_merged_number" integer;--> statement-breakpoint
ALTER TABLE "repos" ADD COLUMN "last_merged_title" text;--> statement-breakpoint
ALTER TABLE "repos" ADD COLUMN "last_merged_url" text;--> statement-breakpoint
ALTER TABLE "repos" ADD COLUMN "last_merged_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "repos" ADD COLUMN "is_hidden_on_card" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "cards" ADD CONSTRAINT "cards_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "users_login_idx" ON "users" USING btree (lower("login"));
--> statement-breakpoint
-- The latest merged pull requests come with the next scan, so make it due now.
UPDATE "sync_states" SET "discovered_at" = NULL, "last_attempt_at" = NULL;
