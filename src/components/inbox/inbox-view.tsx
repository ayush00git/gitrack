"use client";

import { GitPullRequestIcon } from "@primer/octicons-react";
import { useQuery } from "@tanstack/react-query";
import { OlderItems } from "@/components/sync/older-items";
import { NoReposChosen } from "@/components/repos/no-repos-chosen";
import { EmptyState, ErrorState } from "@/components/ui/page-states";
import { apiFetch } from "@/lib/api/client";
import { groupInbox } from "@/lib/inbox/group";
import { queryKeys } from "@/lib/query/keys";
import { isImporting } from "@/lib/sync/auto-sync";
import { useSyncStatus } from "@/lib/sync/use-sync-status";
import type { InboxData } from "@/types/domain";
import { InboxAside } from "./inbox-aside";
import { GroupSection, InboxLayout } from "./inbox-section";
import { InboxSkeleton } from "./inbox-skeleton";

const selectInbox = ({ pullRequests, ...aside }: InboxData) => ({ groups: groupInbox(pullRequests), aside });

export function InboxView() {
  const sync = useSyncStatus();
  const inbox = useQuery({
    queryKey: queryKeys.inbox,
    queryFn: ({ signal }) => apiFetch<InboxData>("/api/inbox", { signal }),
    select: selectInbox,
  });

  // Data already on screen stays there when a background refetch fails.
  if (!inbox.data) {
    if (inbox.isError) return <ErrorState error={inbox.error} onRetry={() => void inbox.refetch()} />;
    return <InboxSkeleton />;
  }

  const { groups, aside } = inbox.data;
  const isFilling = sync.data !== undefined && isImporting(sync.data);
  const hasOpen = groups.needs_you.length + groups.waiting.length + groups.draft.length > 0;

  if (!hasOpen && aside.activeRepos.length === 0) {
    // Until the sync status is known, "nothing" might only mean "not loaded yet".
    if (sync.isPending || isFilling) return <InboxSkeleton />;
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

  return (
    <>
      <InboxLayout aside={<InboxAside {...aside} />}>
        <GroupSection
          group="needs_you"
          items={groups.needs_you}
          emptyText={isFilling ? "Nothing so far." : "Nothing needs you right now."}
        />
        <GroupSection
          group="waiting"
          items={groups.waiting}
          emptyText={isFilling ? "Nothing so far." : "You're not waiting on anyone."}
        />
        {groups.draft.length > 0 && <GroupSection group="draft" items={groups.draft} />}
      </InboxLayout>
      <OlderItems />
    </>
  );
}
