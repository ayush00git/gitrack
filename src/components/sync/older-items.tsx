"use client";

import { HistoryIcon } from "@primer/octicons-react";
import { Button, Spinner } from "@primer/react";
import { describeProgress } from "./sync-notice";
import { useStartSync } from "./use-start-sync";
import { useSyncStatus } from "@/lib/sync/use-sync-status";

// In UTC, so the server and the browser agree on the day.
const dayFormat = new Intl.DateTimeFormat("en", { dateStyle: "medium", timeZone: "UTC" });

/** Ends every list: says how far back it goes, and fetches the rest from GitHub on request. */
export function OlderItems() {
  const { data: status } = useSyncStatus();
  const start = useStartSync();
  if (!status) return null;

  if (status.isLoadingOlder && status.status === "running") {
    return (
      <Centered>
        <span className="flex items-center gap-2">
          <Spinner size="small" srText={null} />
          <span role="status">Loading older items</span>
        </span>
        <span>{describeProgress(status)}</span>
      </Centered>
    );
  }
  // After a failure the notice above the page explains it and offers another try.
  if (!status.historySince || status.isFirstImport) return null;

  const isSyncing = status.status === "running";
  return (
    <Centered>
      <span>Showing activity since {dayFormat.format(new Date(status.historySince))}</span>
      <Button
        leadingVisual={HistoryIcon}
        loading={start.isPending}
        // Not `disabled`, which would drop keyboard focus when a short sync starts.
        aria-disabled={isSyncing}
        onClick={() => {
          if (!isSyncing) start.mutate("older");
        }}
      >
        {isSyncing ? "Load older items after this sync" : "Load older items"}
      </Button>
    </Centered>
  );
}

function Centered({ children }: { children: React.ReactNode }) {
  return (
    <div className="mt-6 flex flex-col items-center gap-2 border-t border-line-muted pt-5 text-sm text-fg-muted">
      {children}
    </div>
  );
}
