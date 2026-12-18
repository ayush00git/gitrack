import "server-only";
import { eq, sql, type SQL } from "drizzle-orm";
import { toIso } from "./mappers";
import type { Database } from "@/db/client";
import { repos, syncStates } from "@/db/schema";
import { STALE_HEARTBEAT_SECONDS } from "@/lib/sync/constants";
import type { SyncStatus } from "@/types/domain";

const NEVER_SYNCED: SyncStatus = {
  status: "idle",
  discoveredAt: null,
  selectedRepos: 0,
  pendingRepos: 0,
  historySince: null,
  phase: null,
  progress: { done: 0, total: null },
  lastSyncedAt: null,
  lastAttemptAt: null,
  error: null,
  warnings: [],
};

// Takes the id as a value: Drizzle drops table names here, so comparing two user_id columns would match everyone.
const countRepos = (userId: string, condition: SQL) =>
  sql<number>`(select count(*) from ${repos}
    where ${repos.userId} = ${userId} and ${repos.isSelected} and ${condition})`.mapWith(Number);

export async function readSyncStatus(db: Database, userId: string): Promise<SyncStatus> {
  const [found] = await db
    .select({
      row: syncStates,
      isStale: sql<boolean>`coalesce(${syncStates.heartbeatAt} < now() - make_interval(secs => ${STALE_HEARTBEAT_SECONDS}), true)`,
      selectedRepos: countRepos(userId, sql`true`),
      pendingRepos: countRepos(userId, sql`${repos.syncedThrough} is null and ${repos.unavailableAt} is null`),
    })
    .from(syncStates)
    .where(eq(syncStates.userId, userId));
  if (!found) return NEVER_SYNCED;

  const { row, isStale } = found;
  // The server stopped halfway through, so nothing else will ever end this run.
  const isDead = row.status === "running" && isStale;
  const status = isDead ? "error" : row.status;
  const errorCode = isDead ? "unknown" : row.errorCode;
  return {
    status,
    discoveredAt: toIso(row.discoveredAt),
    selectedRepos: found.selectedRepos,
    pendingRepos: found.pendingRepos,
    historySince: toIso(row.historySince),
    phase: status === "running" ? row.phase : null,
    progress: {
      done: row.progressTotal === null ? row.progressDone : Math.min(row.progressDone, row.progressTotal),
      total: row.progressTotal,
    },
    lastSyncedAt: toIso(row.lastSyncedAt),
    lastAttemptAt: toIso(row.lastAttemptAt),
    error: status === "error" ? { code: errorCode ?? "unknown", retryAt: toIso(row.retryAt) } : null,
    warnings: row.warnings,
  };
}
