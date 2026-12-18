"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import { START_SYNC_KEY, useStartSync } from "./use-start-sync";
import { queryKeys } from "@/lib/query/keys";
import { isAutoSyncDue } from "@/lib/sync/auto-sync";
import type { SyncStatus } from "@/types/domain";

/** Starts a sync when the data is stale: on page load and when the user comes back to the tab. */
export function useAutoSync(hasStatus: boolean) {
  const queryClient = useQueryClient();
  const { mutate } = useStartSync();

  useEffect(() => {
    if (!hasStatus) return;
    const syncIfDue = () => {
      const status = queryClient.getQueryData<SyncStatus>(queryKeys.sync);
      if (document.visibilityState !== "visible" || !status) return;
      // Focus and visibility events arrive together.
      if (queryClient.isMutating({ mutationKey: START_SYNC_KEY }) > 0) return;
      if (isAutoSyncDue(status, Date.now())) mutate("stale");
    };
    syncIfDue();
    window.addEventListener("focus", syncIfDue);
    document.addEventListener("visibilitychange", syncIfDue);
    return () => {
      window.removeEventListener("focus", syncIfDue);
      document.removeEventListener("visibilitychange", syncIfDue);
    };
  }, [hasStatus, mutate, queryClient]);
}

/** Reloads page data when a sync ends, and after every page while an import fills it. */
export function useRefreshAfterSync(status: SyncStatus | undefined) {
  const queryClient = useQueryClient();
  const previous = useRef<SyncStatus>(undefined);

  useEffect(() => {
    const before = previous.current;
    previous.current = status;
    if (!before || !status) return;
    const hasEnded = before.status === "running" && status.status !== "running";
    // Catches a sync that another tab ran.
    if (hasEnded || before.lastSyncedAt !== status.lastSyncedAt || before.historySince !== status.historySince) {
      void queryClient.invalidateQueries({ queryKey: queryKeys.data });
    }
  }, [status, queryClient]);

  // While an import runs, each stored page shows up as soon as the count moves.
  const isFilling = status?.status === "running" && (status.phase === "discovering" || status.pendingRepos > 0);
  const imported = isFilling ? status.progress.done : 0;
  useEffect(() => {
    if (imported > 0) void queryClient.invalidateQueries({ queryKey: queryKeys.data }, { cancelRefetch: false });
  }, [imported, queryClient]);
}
