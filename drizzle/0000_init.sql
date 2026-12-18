CREATE TABLE "github_tokens" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"access_token_encrypted" text NOT NULL,
	"access_token_expires_at" timestamp with time zone,
	"refresh_token_encrypted" text,
	"refresh_token_expires_at" timestamp with time zone,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "issues" (
	"user_id" uuid NOT NULL,
	"github_id" text NOT NULL,
	"repo_github_id" text NOT NULL,
	"number" integer NOT NULL,
	"title" text NOT NULL,
	"url" text NOT NULL,
	"state" text NOT NULL,
	"state_reason" text,
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	"closed_at" timestamp with time zone,
	"unavailable_at" timestamp with time zone,
	"closing_pull_requests" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"closing_pull_requests_count" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "issues_user_id_github_id_pk" PRIMARY KEY("user_id","github_id")
);
--> statement-breakpoint
CREATE TABLE "pull_requests" (
	"user_id" uuid NOT NULL,
	"github_id" text NOT NULL,
	"repo_github_id" text NOT NULL,
	"number" integer NOT NULL,
	"title" text NOT NULL,
	"url" text NOT NULL,
	"state" text NOT NULL,
	"is_draft" boolean NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	"closed_at" timestamp with time zone,
	"merged_at" timestamp with time zone,
	"unavailable_at" timestamp with time zone,
	"review_state" text DEFAULT 'none' NOT NULL,
	"linked_issues" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"linked_issues_count" integer DEFAULT 0 NOT NULL,
	"mergeable" text DEFAULT 'UNKNOWN' NOT NULL,
	"checks_state" text,
	"checks_failed" integer,
	"checks_total" integer,
	"changes_requested_by" text,
	"changes_requested_at" timestamp with time zone,
	"own_activity_at" timestamp with time zone,
	"other_activity_at" timestamp with time zone,
	"other_activity_by" text,
	"other_activity_is_bot" boolean,
	"other_activity_kind" text,
	CONSTRAINT "pull_requests_user_id_github_id_pk" PRIMARY KEY("user_id","github_id")
);
--> statement-breakpoint
CREATE TABLE "repos" (
	"user_id" uuid NOT NULL,
	"github_id" text NOT NULL,
	"name_with_owner" text NOT NULL,
	"url" text NOT NULL,
	"is_archived" boolean DEFAULT false NOT NULL,
	"unavailable_at" timestamp with time zone,
	CONSTRAINT "repos_user_id_github_id_pk" PRIMARY KEY("user_id","github_id")
);
--> statement-breakpoint
CREATE TABLE "sync_states" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"status" text DEFAULT 'idle' NOT NULL,
	"run_id" uuid,
	"heartbeat_at" timestamp with time zone,
	"phase" text,
	"progress_done" integer DEFAULT 0 NOT NULL,
	"progress_total" integer,
	"synced_through" timestamp with time zone,
	"last_synced_at" timestamp with time zone,
	"last_attempt_at" timestamp with time zone,
	"error_code" text,
	"retry_at" timestamp with time zone,
	"warnings" jsonb DEFAULT '[]'::jsonb NOT NULL
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"github_id" bigint NOT NULL,
	"login" text NOT NULL,
	"name" text,
	"avatar_url" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "users_github_id_unique" UNIQUE("github_id")
);
--> statement-breakpoint
ALTER TABLE "github_tokens" ADD CONSTRAINT "github_tokens_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "issues" ADD CONSTRAINT "issues_user_id_repo_github_id_repos_user_id_github_id_fk" FOREIGN KEY ("user_id","repo_github_id") REFERENCES "public"."repos"("user_id","github_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pull_requests" ADD CONSTRAINT "pull_requests_user_id_repo_github_id_repos_user_id_github_id_fk" FOREIGN KEY ("user_id","repo_github_id") REFERENCES "public"."repos"("user_id","github_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "repos" ADD CONSTRAINT "repos_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sync_states" ADD CONSTRAINT "sync_states_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "issues_user_state_updated_idx" ON "issues" USING btree ("user_id","state","updated_at");--> statement-breakpoint
CREATE INDEX "issues_user_repo_idx" ON "issues" USING btree ("user_id","repo_github_id");--> statement-breakpoint
CREATE INDEX "pull_requests_user_state_updated_idx" ON "pull_requests" USING btree ("user_id","state","updated_at");--> statement-breakpoint
CREATE INDEX "pull_requests_user_repo_idx" ON "pull_requests" USING btree ("user_id","repo_github_id");--> statement-breakpoint
CREATE INDEX "repos_user_name_idx" ON "repos" USING btree ("user_id","name_with_owner");--> statement-breakpoint
CREATE UNIQUE INDEX "sync_states_run_id_idx" ON "sync_states" USING btree ("run_id");