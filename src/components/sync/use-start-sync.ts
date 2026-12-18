"use client";

import { useMutation, useMutationState, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "@/lib/api/client";
import { queryKeys } from "@/lib/query/keys";
import type { SyncReason } from "@/lib/sync/lease";
import type { SyncStatus } from "@/types/domain";

export const START_SYNC_KEY = ["start-sync"];

export function useStartSync() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationKey: START_SYNC_KEY,
    mutationFn: (reason: SyncReason) =>
      apiFetch<SyncStatus>("/api/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason }),
      }),
    onSuccess: async (status) => {
      // A poll that left before the sync started would overwrite this with the old status.
      await queryClient.cancelQueries({ queryKey: queryKeys.sync });
      queryClient.setQueryData(queryKeys.sync, status);
    },
  });
}

/** Why the latest manual request to sync didn't reach the server, or null. */
export function useManualSyncError(): string | null {
  const requests = useMutationState({
    filters: { mutationKey: START_SYNC_KEY, predicate: ({ state }) => state.variables === "manual" },
    select: ({ state }) => (state.status === "error" ? (state.error?.message ?? null) : null),
  });
  return requests.at(-1) ?? null;
}
