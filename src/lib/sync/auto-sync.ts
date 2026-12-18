import { AUTO_SYNC_AFTER_MS } from "./constants";
import type { SyncStatus } from "@/types/domain";

/** Whether opening or returning to the page should start a sync. The server has the final say. */
export function isAutoSyncDue(status: SyncStatus, now: number): boolean {
  if (status.status === "running" || status.error?.code === "auth") return false;
  if (isRetryBlocked(status, now)) return false;
  if (status.lastAttemptAt === null) return true;
  if (status.status === "idle" && status.pendingRepos > 0) return true;
  const latest = Math.max(Date.parse(status.lastAttemptAt), status.lastSyncedAt ? Date.parse(status.lastSyncedAt) : 0);
  return now - latest > AUTO_SYNC_AFTER_MS;
}

/** GitHub asked to wait, and that time isn't over yet. */
export function isRetryBlocked(status: SyncStatus, now: number): boolean {
  return status.error?.retryAt != null && Date.parse(status.error.retryAt) > now;
}

/** Chosen repos are still waiting for their items, and nothing went wrong so far. */
export function isImporting(status: SyncStatus): boolean {
  return status.pendingRepos > 0 && status.status !== "error";
}
