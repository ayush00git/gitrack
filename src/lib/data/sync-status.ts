import "server-only";
import { eq, sql } from "drizzle-orm";
import { toIso } from "./mappers";
import type { Database } from "@/db/client";
import { syncStates } from "@/db/schema";
import { STALE_HEARTBEAT_SECONDS } from "@/lib/sync/constants";
import type { SyncStatus } from "@/types/domain";

const NEVER_SYNCED: SyncStatus = {
  status: "idle",
  isFirstImport: true,
  historySince: null,
  isLoadingOlder: false,
  phase: null,
  progress: { done: 0, total: null },
  lastSyncedAt: null,
  lastAttemptAt: null,
  error: null,
  warnings: [],
};

export async function readSyncStatus(db: Database, userId: string): Promise<SyncStatus> {
  const [found] = await db
    .select({
      row: syncStates,
      isStale: sql<boolean>`coalesce(${syncStates.heartbeatAt} < now() - make_interval(secs => ${STALE_HEARTBEAT_SECONDS}), true)`,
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
    isFirstImport: row.lastSyncedAt === null,
    historySince: toIso(row.historySince),
    isLoadingOlder: row.lastSyncedAt !== null && row.historySince === null && row.syncedThrough === null,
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
