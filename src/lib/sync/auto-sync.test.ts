import { expect, it } from "vitest";
import { isAutoSyncDue } from "./auto-sync";
import type { SyncStatus } from "@/types/domain";

const NOW = Date.parse("2026-01-01T12:00:00Z");
const ago = (minutes: number) => new Date(NOW - minutes * 60_000).toISOString();

const isDue = (overrides: Partial<SyncStatus>) =>
  isAutoSyncDue(
    {
      status: "idle",
      discoveredAt: ago(60),
      selectedRepos: 1,
      pendingRepos: 0,
      historySince: null,
      phase: null,
      progress: { done: 0, total: null },
      lastSyncedAt: ago(60),
      lastAttemptAt: ago(60),
      error: null,
      warnings: [],
      ...overrides,
    },
    NOW,
  );

it("syncs when nothing happened for five minutes", () => {
  expect(isDue({})).toBe(true);
  expect(isDue({ lastSyncedAt: null, lastAttemptAt: null })).toBe(true);
  expect(isDue({ lastSyncedAt: ago(4) })).toBe(false);
  expect(isDue({ lastAttemptAt: ago(4) })).toBe(false);
  expect(isDue({ lastAttemptAt: ago(1), pendingRepos: 1 })).toBe(true);
  expect(isDue({ lastAttemptAt: ago(1), pendingRepos: 1, status: "error" })).toBe(false);
});

it("waits while a sync is running, limited or pointless", () => {
  expect(isDue({ status: "running" })).toBe(false);
  expect(isDue({ status: "error", error: { code: "auth", retryAt: null } })).toBe(false);
  expect(isDue({ status: "error", error: { code: "rate_limit", retryAt: ago(-1) } })).toBe(false);
  expect(isDue({ status: "error", error: { code: "rate_limit", retryAt: ago(1) } })).toBe(true);
});
