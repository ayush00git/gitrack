"use client";

import { AlertIcon } from "@primer/octicons-react";
import { Banner, ProgressBar } from "@primer/react";
import { useTransition } from "react";
import { useNow } from "./use-now";
import { useManualSyncError, useStartSync } from "./use-start-sync";
import { signInWithGitHub } from "@/lib/auth/actions";
import { formatRelativeTime, pluralize } from "@/lib/format";
import { isRetryBlocked } from "@/lib/sync/auto-sync";
import { useSyncStatus } from "@/lib/sync/use-sync-status";
import type { SyncErrorCode, SyncStatus, SyncWarning } from "@/types/domain";

type SyncError = NonNullable<SyncStatus["error"]>;

const ERROR_TITLES: Record<SyncErrorCode, string> = {
  auth: "Sign in with GitHub again",
  rate_limit: "GitHub's rate limit was reached",
  github_unavailable: "GitHub isn't responding",
  unknown: "The last sync didn't finish",
};

function explainError({ code, retryAt }: SyncError, isWaiting: boolean, now: number): string {
  switch (code) {
    case "auth":
      return "GitHub no longer accepts gitrack's access to your account, so syncing has stopped.";
    case "rate_limit":
      return isWaiting && retryAt
        ? `Syncing can continue ${formatRelativeTime(retryAt, now)}.`
        : "Syncing can continue now.";
    case "github_unavailable":
      return "gitrack couldn't get an answer from GitHub. Try again in a few minutes.";
    case "unknown":
      return "Something went wrong on our side. Try again.";
  }
}

function explainShownData({ lastSyncedAt }: SyncStatus, now: number): string {
  return lastSyncedAt
    ? `You're still seeing the data from ${formatRelativeTime(lastSyncedAt, now)}.`
    : "You can still see what was imported so far.";
}

export function describeProgress({ phase, progress: { done, total } }: SyncStatus): string {
  if (total === null) return "Asking GitHub how much there is to import";
  if (phase === "finishing") return "Checking the last details";
  return `${done.toLocaleString("en")} of ${pluralize(total, "item")} imported`;
}

function ImportProgress({ status }: { status: SyncStatus }) {
  const { done, total } = status.progress;
  const text = describeProgress(status);
  const percent = total === null ? 0 : total === 0 ? 100 : Math.round((done / total) * 100);
  return (
    <section aria-label="First import" className="mb-6">
      <p className="mb-2 text-sm text-fg-muted">
        <span className="font-semibold text-fg">Importing the last 3 months, newest first.</span> {text}. You can use gitrack meanwhile.
      </p>
      <ProgressBar progress={percent} barSize="small" aria-label="Import progress" aria-valuetext={text} />
    </section>
  );
}

function SyncErrorBanner({ status, error }: { status: SyncStatus; error: SyncError }) {
  const start = useStartSync();
  const [isSigningIn, startSignIn] = useTransition();
  const now = useNow();
  const isWaiting = isRetryBlocked(status, now);
  let action: React.ReactNode;
  if (error.code === "auth") {
    action = (
      <Banner.PrimaryAction loading={isSigningIn} onClick={() => startSignIn(() => signInWithGitHub())}>
        Sign in again
      </Banner.PrimaryAction>
    );
  } else if (!isWaiting) {
    action = (
      <Banner.PrimaryAction loading={start.isPending} onClick={() => start.mutate("manual")}>
        Try again
      </Banner.PrimaryAction>
    );
  }
  return (
    <Banner
      className="mb-6"
      variant="warning"
      title={ERROR_TITLES[error.code]}
      description={`${explainError(error, isWaiting, now)} ${explainShownData(status, now)}`}
      primaryAction={action}
    />
  );
}

function explainWarning({ code, count }: SyncWarning): string {
  if (code === "partial_data") {
    return `GitHub left out some data for ${pluralize(count, "item")}, so they may be missing or incomplete here.`;
  }
  return count === 1
    ? "1 item is no longer public on GitHub. You still see its last known details."
    : `${pluralize(count, "item")} are no longer public on GitHub. You still see their last known details.`;
}

function WarningList({ warnings }: { warnings: SyncWarning[] }) {
  return (
    <ul className="mb-6 space-y-1 text-sm text-fg-muted">
      {warnings.map((warning) => (
        <li key={warning.code} className="flex gap-2">
          <span className="flex h-[21px] shrink-0 items-center text-attention">
            <AlertIcon aria-label="Warning" />
          </span>
          {explainWarning(warning)}
        </li>
      ))}
    </ul>
  );
}

/** What screen readers hear. Leaves out counts and times, so polling doesn't repeat it. */
function describeForScreenReader(status: SyncStatus, isImporting: boolean, requestError: string | null): string {
  if (requestError) return requestError;
  if (status.error) return ERROR_TITLES[status.error.code];
  if (isImporting) return "Importing your pull requests and issues";
  return status.warnings.map(explainWarning).join(" ");
}

/** Above every page: first-import progress, sync errors and warnings. */
export function SyncNotice() {
  const { data: status } = useSyncStatus();
  const requestError = useManualSyncError();
  if (!status) return null;

  // Also covers the moment before the first import has started.
  const isImporting = status.isFirstImport && status.status !== "error";
  return (
    <>
      <div role="status" className="sr-only">
        {describeForScreenReader(status, isImporting, requestError)}
      </div>
      {requestError && (
        <Banner className="mb-6" variant="warning" title="The sync didn't start" description={requestError} />
      )}
      {status.error ? (
        <SyncErrorBanner status={status} error={status.error} />
      ) : isImporting ? (
        <ImportProgress status={status} />
      ) : (
        status.warnings.length > 0 && <WarningList warnings={status.warnings} />
      )}
    </>
  );
}
