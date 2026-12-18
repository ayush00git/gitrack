"use client";

import { useQuery } from "@tanstack/react-query";
import { apiFetch } from "@/lib/api/client";
import { queryKeys } from "@/lib/query/keys";
import type { SyncStatus } from "@/types/domain";

const RUNNING_POLL_MS = 1_000;

/** Current sync status; polls only while a sync is running. */
export function useSyncStatus() {
  return useQuery({
    queryKey: queryKeys.sync,
    queryFn: ({ signal }) => apiFetch<SyncStatus>("/api/sync", { signal }),
    refetchInterval: (query) => (query.state.data?.status === "running" ? RUNNING_POLL_MS : false),
  });
}
