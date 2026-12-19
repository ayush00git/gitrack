import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  foreignKey,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import type {
  ActivityKind,
  ChecksState,
  IssueState,
  LinkedRef,
  Mergeable,
  PullRequestState,
  ReviewState,
  SyncErrorCode,
  SyncPhase,
  SyncStatusValue,
  SyncWarning,
} from "@/types/domain";

/*
 * Every table except `users` is keyed by user_id first, and references between
 * them include user_id. One user's rows therefore cannot point at another's,
 * and deleting the user row removes everything through ON DELETE CASCADE.
 */

const at = (name: string) => timestamp(name, { withTimezone: true, mode: "date" });

export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  /** GitHub's numeric account id. Stable when the login is renamed. */
  githubId: bigint("github_id", { mode: "number" }).notNull().unique(),
  login: text("login").notNull(),
  name: text("name"),
  avatarUrl: text("avatar_url").notNull(),
  createdAt: at("created_at").notNull().defaultNow(),
}, (t) => [index("users_login_idx").on(sql`lower(${t.login})`)]);

/** Tokens live apart from `users` so that ordinary user reads never load them. */
export const githubTokens = pgTable("github_tokens", {
  userId: uuid("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  /** AES-256-GCM ciphertext, never the plain token. */
  accessTokenEncrypted: text("access_token_encrypted").notNull(),
  /** Set only when the OAuth app issues expiring tokens. */
  accessTokenExpiresAt: at("access_token_expires_at"),
  refreshTokenEncrypted: text("refresh_token_encrypted"),
  refreshTokenExpiresAt: at("refresh_token_expires_at"),
  updatedAt: at("updated_at").notNull().defaultNow(),
});

export const repos = pgTable(
  "repos",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** GitHub node id. Stable when the repo is renamed or transferred. */
    githubId: text("github_id").notNull(),
    nameWithOwner: text("name_with_owner").notNull(),
    url: text("url").notNull(),
    isArchived: boolean("is_archived").notNull().default(false),
    ownerAvatarUrl: text("owner_avatar_url").notNull().default(""),
    /** Only chosen repos have their PRs and issues fetched and shown. */
    isSelected: boolean("is_selected").notNull().default(false),
    /** Start of the last sync that covered this repo. Null means it still has to be fetched. */
    syncedThrough: at("synced_through"),

    /* What the repo picker shows, from a light scan of everything the user opened. */
    openPulls: integer("open_pulls").notNull().default(0),
    mergedPulls: integer("merged_pulls").notNull().default(0),
    closedPulls: integer("closed_pulls").notNull().default(0),
    openIssues: integer("open_issues").notNull().default(0),
    closedIssues: integer("closed_issues").notNull().default(0),
    lastContributionAt: at("last_contribution_at"),
    /* The user's latest merged PR here, for their profile card. */
    lastMergedNumber: integer("last_merged_number"),
    lastMergedTitle: text("last_merged_title"),
    lastMergedUrl: text("last_merged_url"),
    lastMergedAt: at("last_merged_at"),
    /** The user doesn't want this repo on their card. */
    isHiddenOnCard: boolean("is_hidden_on_card").notNull().default(false),
    /** Set when GitHub no longer returns the repo (deleted or made private). */
    unavailableAt: at("unavailable_at"),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.githubId] }),
    index("repos_user_name_idx").on(t.userId, t.nameWithOwner),
  ],
);

export const pullRequests = pgTable(
  "pull_requests",
  {
    userId: uuid("user_id").notNull(),
    githubId: text("github_id").notNull(),
    repoGithubId: text("repo_github_id").notNull(),
    number: integer("number").notNull(),
    title: text("title").notNull(),
    url: text("url").notNull(),
    state: text("state").$type<PullRequestState>().notNull(),
    isDraft: boolean("is_draft").notNull(),
    createdAt: at("created_at").notNull(),
    /** GitHub's updatedAt, shown as "last activity". */
    updatedAt: at("updated_at").notNull(),
    closedAt: at("closed_at"),
    mergedAt: at("merged_at"),
    /** Set when GitHub no longer returns this PR. */
    unavailableAt: at("unavailable_at"),

    reviewState: text("review_state").$type<ReviewState>().notNull().default("none"),
    linkedIssues: jsonb("linked_issues").$type<LinkedRef[]>().notNull().default([]),
    /** GitHub's total, which can exceed linkedIssues.length. */
    linkedIssuesCount: integer("linked_issues_count").notNull().default(0),

    /* Fetched only while the PR is open; cleared when it closes. */
    mergeable: text("mergeable").$type<Mergeable>().notNull().default("UNKNOWN"),
    checksState: text("checks_state").$type<ChecksState>(),
    checksFailed: integer("checks_failed"),
    checksTotal: integer("checks_total"),
    changesRequestedBy: text("changes_requested_by"),
    changesRequestedAt: at("changes_requested_at"),
    /** When the author last pushed, commented or reviewed. */
    ownActivityAt: at("own_activity_at"),
    /** The newest comment or non-approving review by anyone other than the author. */
    otherActivityAt: at("other_activity_at"),
    otherActivityBy: text("other_activity_by"),
    otherActivityIsBot: boolean("other_activity_is_bot"),
    otherActivityKind: text("other_activity_kind").$type<ActivityKind>(),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.githubId] }),
    foreignKey({
      columns: [t.userId, t.repoGithubId],
      foreignColumns: [repos.userId, repos.githubId],
    }).onDelete("cascade"),
    index("pull_requests_user_state_updated_idx").on(t.userId, t.state, t.updatedAt),
    index("pull_requests_user_repo_idx").on(t.userId, t.repoGithubId),
  ],
);

export const issues = pgTable(
  "issues",
  {
    userId: uuid("user_id").notNull(),
    githubId: text("github_id").notNull(),
    repoGithubId: text("repo_github_id").notNull(),
    number: integer("number").notNull(),
    title: text("title").notNull(),
    url: text("url").notNull(),
    state: text("state").$type<IssueState>().notNull(),
    /** GitHub's stateReason, for example COMPLETED or NOT_PLANNED. */
    stateReason: text("state_reason"),
    createdAt: at("created_at").notNull(),
    updatedAt: at("updated_at").notNull(),
    closedAt: at("closed_at"),
    unavailableAt: at("unavailable_at"),
    closingPullRequests: jsonb("closing_pull_requests").$type<LinkedRef[]>().notNull().default([]),
    closingPullRequestsCount: integer("closing_pull_requests_count").notNull().default(0),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.githubId] }),
    foreignKey({
      columns: [t.userId, t.repoGithubId],
      foreignColumns: [repos.userId, repos.githubId],
    }).onDelete("cascade"),
    index("issues_user_state_updated_idx").on(t.userId, t.state, t.updatedAt),
    index("issues_user_repo_idx").on(t.userId, t.repoGithubId),
  ],
);

/** The card a user can put on their GitHub profile. Without a row, or disabled, nothing is public. */
export const cards = pgTable("cards", {
  userId: uuid("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  isEnabled: boolean("is_enabled").notNull().default(false),
  /** Whether merges into the user's own repos count too. */
  includesOwnRepos: boolean("includes_own_repos").notNull().default(false),
});

/**
 * One row per user, doubling as the sync lock. A sync owns the row while
 * status = 'running', run_id matches and the heartbeat is recent.
 */
export const syncStates = pgTable(
  "sync_states",
  {
    userId: uuid("user_id")
      .primaryKey()
      .references(() => users.id, { onDelete: "cascade" }),
    status: text("status").$type<SyncStatusValue>().notNull().default("idle"),
    runId: uuid("run_id"),
    heartbeatAt: at("heartbeat_at"),
    phase: text("phase").$type<SyncPhase>(),
    progressDone: integer("progress_done").notNull().default(0),
    progressTotal: integer("progress_total"),
    /** When the list of repos to choose from was last refreshed. */
    discoveredAt: at("discovered_at"),
    /** Only items updated since then are fetched and shown. Null means everything. */
    historySince: at("history_since"),
    /** End time of the last successful sync, shown as "last synced". */
    lastSyncedAt: at("last_synced_at"),
    lastAttemptAt: at("last_attempt_at"),
    errorCode: text("error_code").$type<SyncErrorCode>(),
    /** For rate limits: when it is worth trying again. */
    retryAt: at("retry_at"),
    warnings: jsonb("warnings").$type<SyncWarning[]>().notNull().default([]),
  },
  (t) => [uniqueIndex("sync_states_run_id_idx").on(t.runId)],
);
