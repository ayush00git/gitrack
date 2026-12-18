"use client";

import { SyncIcon } from "@primer/octicons-react";
import { IconButton, Spinner } from "@primer/react";
import { useState } from "react";
import { useAutoSync, useRefreshAfterSync } from "./use-auto-sync";
import { useNow } from "./use-now";
import { useStartSync } from "./use-start-sync";
import { formatRelativeTime } from "@/lib/format";
import { isRetryBlocked } from "@/lib/sync/auto-sync";
import { useSyncStatus } from "@/lib/sync/use-sync-status";
import type { SyncStatus } from "@/types/domain";

const BusyIcon = () => <Spinner size="small" srText={null} />;

function describe(status: SyncStatus, isBusy: boolean, now: number): string {
  if (isBusy) return status.phase === "discovering" ? "Finding repositories" : "Syncing";
  return status.lastSyncedAt ? `Synced ${formatRelativeTime(status.lastSyncedAt, now)}` : "Not synced yet";
}

/** Header control: "last synced" time and the manual refresh button. */
export function SyncControl() {
  const { data: status } = useSyncStatus();
  const start = useStartSync();
  const now = useNow();
  const [wasPressed, setWasPressed] = useState(false);
  useAutoSync(status !== undefined);
  useRefreshAfterSync(status);

  const isBusy = start.isPending || status?.status === "running";
  const retryAt = status && isRetryBlocked(status, now) ? status.error?.retryAt : null;
  const text = status ? describe(status, isBusy, now) : "";
  const isDisabled = isBusy || Boolean(retryAt) || !status;

  let announcement = "";
  if (wasPressed && isBusy) announcement = "Syncing";
  else if (wasPressed && status?.status === "idle") announcement = "Sync finished";

  return (
    <div className="flex items-center gap-2">
      {/* Narrow screens and screen readers get this from the button's description. */}
      <span aria-hidden className="hidden text-sm whitespace-nowrap text-fg-muted sm:inline">
        {text}
      </span>
      <IconButton
        variant="invisible"
        icon={isBusy ? BusyIcon : SyncIcon}
        aria-label="Sync now"
        description={retryAt ? `${text}. GitHub allows the next sync ${formatRelativeTime(retryAt, now)}.` : text || undefined}
        // Not `disabled`, which would drop keyboard focus and hide the description.
        aria-disabled={isDisabled}
        onClick={() => {
          if (isDisabled) return;
          setWasPressed(true);
          start.mutate("manual");
        }}
      />
      <span role="status" className="sr-only">
        {announcement}
      </span>
    </div>
  );
}
