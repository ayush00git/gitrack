"use client";

import { GitPullRequestIcon } from "@primer/octicons-react";
import { Button } from "@primer/react";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { NoReposChosen } from "@/components/repos/no-repos-chosen";
import { OlderItems } from "@/components/sync/older-items";
import { EmptyState, ErrorState } from "@/components/ui/page-states";
import { apiFetch } from "@/lib/api/client";
import type { InboxGroup } from "@/lib/inbox/classify";
import { buildRepoWall, filterWall } from "@/lib/inbox/repo-wall";
import { queryKeys } from "@/lib/query/keys";
import { isImporting } from "@/lib/sync/auto-sync";
import { useSyncStatus } from "@/lib/sync/use-sync-status";
import type { InboxData } from "@/types/domain";
import { InboxHeadline } from "./inbox-headline";
import { InboxSkeleton } from "./inbox-skeleton";
import { RepoWindow, useRepoWindow } from "./repo-window";
import { QuietTile, RepoTile } from "./repo-tile";
import { WallGrid } from "./wall-grid";

const EMPTY_TEXT: Record<InboxGroup, string> = {
  needs_you: "Nothing needs you right now.",
  waiting: "You're not waiting on anyone.",
  draft: "You have no drafts.",
};

/** The chosen repos as a wall of cards, each with its open PRs. */
export function InboxView() {
  const sync = useSyncStatus();
  const repoWindow = useRepoWindow();
  const [group, setGroup] = useState<InboxGroup | null>(null);
  const inbox = useQuery({
    queryKey: queryKeys.inbox,
    queryFn: ({ signal }) => apiFetch<InboxData>("/api/inbox", { signal }),
    select: buildRepoWall,
  });

  // Data already on screen stays there when a background refetch fails.
  if (!inbox.data) {
    if (inbox.isError) return <ErrorState error={inbox.error} onRetry={() => void inbox.refetch()} />;
    return <InboxSkeleton />;
  }

  const { totals, active, quiet } = inbox.data;
  if (active.length + quiet.length === 0) {
    // Until the sync status is known, "nothing" might only mean "not loaded yet".
    if (sync.isPending || (sync.data && isImporting(sync.data))) return <InboxSkeleton />;
    if (sync.data?.selectedRepos === 0) return <NoReposChosen />;
    return (
      <>
        <EmptyState icon={GitPullRequestIcon} title="Nothing here yet">
          Your pull requests and issues in the repositories you chose appear here.
        </EmptyState>
        <OlderItems />
      </>
    );
  }

  const shown = filterWall(active, group);
  return (
    <>
      <InboxHeadline totals={totals} chosen={group} onChoose={setGroup} />
      {shown.length > 0 ? (
        <WallGrid>
          {shown.map((card, index) => (
            // Keyed by filter too, so that choosing one brings its repos in afresh.
            <RepoTile key={`${group}-${card.summary.id}`} index={index} card={card} onOpen={repoWindow.open} />
          ))}
        </WallGrid>
      ) : (
        <div className="flex flex-wrap items-center gap-3 text-lg text-fg-muted">
          {group ? EMPTY_TEXT[group] : "You have no open pull requests."}
          {group && (
            <Button size="small" onClick={() => setGroup(null)}>
              Show everything
            </Button>
          )}
        </div>
      )}
      {!group && quiet.length > 0 && (
        <section aria-labelledby="quiet-repos" className="mt-10">
          <h2 id="quiet-repos" className="mb-3 text-base text-fg-muted">
            Quiet right now
          </h2>
          <div className="flex flex-wrap gap-2">
            {quiet.map((summary, index) => (
              <QuietTile key={summary.id} index={index} summary={summary} onOpen={repoWindow.open} />
            ))}
          </div>
        </section>
      )}
      <OlderItems />
      {repoWindow.name && <RepoWindow key={repoWindow.name} name={repoWindow.name} onClose={repoWindow.close} />}
    </>
  );
}
