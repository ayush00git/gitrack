import "server-only";
import { and, eq, isNotNull, isNull, lt, or, sql, type SQL } from "drizzle-orm";
import type { AnyPgColumn } from "drizzle-orm/pg-core";
import { AUTO_SYNC_AFTER_MS, CARD_REFRESH_HOURS, HISTORY_MONTHS, STALE_HEARTBEAT_SECONDS } from "./constants";
import type { Database } from "@/db/client";
import { repos, syncStates, users } from "@/db/schema";
import type { GitHubError } from "@/lib/github/errors";
import type { SyncPhase, SyncWarning } from "@/types/domain";

export type Transaction = Parameters<Parameters<Database["transaction"]>[0]>[0];
/**
 * "discover" only refreshes the list of repos; "older" goes one step further back.
 * "card" is like "discover", for a profile card that was viewed, and runs at most once a day.
 */
export type SyncReason = "stale" | "manual" | "older" | "discover" | "card";

/** One sync of one user. It may only write while sync_states still names this run. */
export interface SyncRun {
  userId: string;
  runId: string;
  /** By the database clock. */
  startedAt: Date;
  reason: SyncReason;
  /** Null until the repos were listed for the first time. */
  discoveredAt: Date | null;
  /** Items not updated since then are skipped. Null means no limit. */
  historySince: Date | null;
}

/** Another run took over, or the account was deleted. The run must stop without writing anything. */
export class LeaseLostError extends Error {
  constructor() {
    super("This sync no longer owns the lease.");
    this.name = "LeaseLostError";
  }
}

const FOREIGN_KEY_VIOLATION = "23503";

const olderThan = (column: AnyPgColumn, seconds: number): SQL =>
  sql`${column} < now() - make_interval(secs => ${seconds})`;

const isNotRunning = sql`${syncStates.status} <> 'running'`;

const isDead = and(
  eq(syncStates.status, "running"),
  or(isNull(syncStates.heartbeatAt), olderThan(syncStates.heartbeatAt, STALE_HEARTBEAT_SECONDS)),
);

/** An automatic sync is due. Signing in again clears the attempt time, which makes it due at once. */
const isDue = or(
  isNull(syncStates.lastAttemptAt),
  and(
    olderThan(syncStates.lastAttemptAt, AUTO_SYNC_AFTER_MS / 1000),
    or(isNull(syncStates.lastSyncedAt), olderThan(syncStates.lastSyncedAt, AUTO_SYNC_AFTER_MS / 1000)),
  ),
);

/**
 * Anyone can view a card, so this alone decides how often that may cost the user a sync:
 * once a day, or once an hour while it keeps failing.
 */
const isCardDue = and(
  or(isNull(syncStates.discoveredAt), olderThan(syncStates.discoveredAt, CARD_REFRESH_HOURS * 3_600)),
  or(isNull(syncStates.lastAttemptAt), olderThan(syncStates.lastAttemptAt, 3_600)),
);

/** Repos were chosen that no sync has covered yet. After an error the normal pause applies. */
const hasPendingRepos = (userId: string) =>
  and(
    eq(syncStates.status, "idle"),
    sql`exists (select 1 from ${repos} where ${repos.userId} = ${userId}
      and ${repos.isSelected} and ${repos.syncedThrough} is null and ${repos.unavailableAt} is null)`,
  );

/**
 * Claims the user's sync in a single statement, so of several simultaneous requests one wins.
 * Returns null if a sync is running, a rate limit is in force, or an automatic sync isn't due.
 */
export async function acquireLease(db: Database, userId: string, reason: SyncReason): Promise<SyncRun | null> {
  const claim = {
    status: "running" as const,
    runId: crypto.randomUUID(),
    heartbeatAt: sql`now()`,
    lastAttemptAt: sql`now()`,
    phase: "fetching" as const,
    progressDone: 0,
    progressTotal: null,
    errorCode: null,
    retryAt: null,
  };
  // Whole seconds, like GitHub's dates.
  const historySince = sql`date_trunc('second', now() - make_interval(months => ${HISTORY_MONTHS}))`;
  try {
    const [row] = await db
      .insert(syncStates)
      .values({ userId, ...claim, historySince })
      .onConflictDoUpdate({
        target: syncStates.userId,
        set: claim,
        setWhere: and(
          or(isDead, and(isNotRunning, reason === "stale" ? or(isDue, hasPendingRepos(userId)) : undefined)),
          reason === "older" ? isNotNull(syncStates.historySince) : undefined,
          reason === "card" ? isCardDue : undefined,
          or(isNull(syncStates.retryAt), lt(syncStates.retryAt, sql`now()`)),
        ),
      })
      .returning({
        startedAt: syncStates.lastAttemptAt,
        discoveredAt: syncStates.discoveredAt,
        historySince: syncStates.historySince,
      });
    if (!row?.startedAt) return null;
    return {
      userId,
      runId: claim.runId,
      startedAt: row.startedAt,
      reason,
      discoveredAt: row.discoveredAt,
      historySince: row.historySince,
    };
  } catch (error) {
    // The account was deleted after the request was authenticated.
    if (isForeignKeyViolation(error)) return null;
    throw error;
  }
}

function isForeignKeyViolation(error: unknown): boolean {
  const cause = error instanceof Error ? (error.cause ?? error) : error;
  return typeof cause === "object" && cause !== null && "code" in cause && cause.code === FOREIGN_KEY_VIOLATION;
}

const ownedBy = ({ userId, runId }: SyncRun) =>
  and(eq(syncStates.userId, userId), eq(syncStates.runId, runId), eq(syncStates.status, "running"));

type StateChange = Omit<Partial<typeof syncStates.$inferInsert>, "heartbeatAt" | "progressDone" | "lastSyncedAt" | "discoveredAt"> & {
  discoveredAt?: SQL;
  progressDone?: SQL;
  lastSyncedAt?: SQL;
};

/**
 * Runs `write` in a transaction that first proves, and locks, ownership of the lease: a
 * takeover has to wait for the commit, and a run that was taken over can't commit at all.
 */
export async function writeWithLease(
  db: Database,
  run: SyncRun,
  write: ((tx: Transaction) => Promise<void>) | null,
  change: StateChange = {},
): Promise<void> {
  await db.transaction(async (tx) => {
    // Deleting the account and signing in lock the user row first too, so they can't deadlock with this.
    await tx.select({ id: users.id }).from(users).where(eq(users.id, run.userId)).for("no key update");
    const owned = await tx
      .update(syncStates)
      .set({ heartbeatAt: sql`now()`, ...change })
      .where(ownedBy(run))
      .returning({ userId: syncStates.userId });
    if (owned.length === 0) throw new LeaseLostError();
    await write?.(tx);
  });
}

/** Keeps the lease alive during slow requests. The next write notices if it was lost. */
export function startHeartbeat(db: Database, run: SyncRun): () => void {
  const timer = setInterval(() => {
    db.update(syncStates)
      .set({ heartbeatAt: sql`now()` })
      .where(ownedBy(run))
      .catch(() => undefined);
  }, (STALE_HEARTBEAT_SECONDS / 6) * 1000);
  timer.unref();
  return () => clearInterval(timer);
}

export const addProgress = (count: number): StateChange => ({
  progressDone: sql`${syncStates.progressDone} + ${count}`,
});

export async function enterPhase(db: Database, run: SyncRun, phase: SyncPhase): Promise<void> {
  await writeWithLease(db, run, null, { phase });
}

/** `warnings` is null for a run that fetched no items, which says nothing about their state. */
export async function finishRun(db: Database, run: SyncRun, warnings: SyncWarning[] | null): Promise<void> {
  await writeWithLease(db, run, null, {
    status: "idle",
    phase: null,
    ...(warnings && { lastSyncedAt: sql`now()`, warnings }),
  });
}

/** Leaves the synced data and the repos' synced_through alone, so the next sync covers the same period again. */
export async function failRun(db: Database, run: SyncRun, error: Pick<GitHubError, "code" | "retryAt">): Promise<void> {
  await writeWithLease(db, run, null, {
    status: "error",
    phase: null,
    errorCode: error.code,
    retryAt: error.retryAt,
  });
}
