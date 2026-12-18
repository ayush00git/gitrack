"use client";

import { GitPullRequestIcon } from "@primer/octicons-react";
import { useQuery } from "@tanstack/react-query";
import { OlderItems } from "@/components/sync/older-items";
import { EmptyState, ErrorState } from "@/components/ui/page-states";
import { apiFetch } from "@/lib/api/client";
import { groupInbox } from "@/lib/inbox/group";
import { queryKeys } from "@/lib/query/keys";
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
  const isIncomplete = sync.data?.isFirstImport ?? false;
  const hasOpen = groups.needs_you.length + groups.waiting.length + groups.draft.length > 0;

  if (!hasOpen && aside.activeRepos.length === 0) {
    // Until the sync status is known, "nothing" might only mean "not imported yet". An
    // import brings the first items within seconds.
    if (sync.isPending || (isIncomplete && sync.data?.status !== "error")) return <InboxSkeleton />;
    return isIncomplete ? (
      <EmptyState icon={GitPullRequestIcon} title="Your pull requests aren't imported yet">
        The first import didn&apos;t finish. Refresh to try again.
      </EmptyState>
    ) : (
      <>
        <EmptyState icon={GitPullRequestIcon} title="Nothing here yet">
          Pull requests and issues you open in public repositories appear here.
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
          emptyText={isIncomplete ? "Nothing so far." : "Nothing needs you right now."}
        />
        <GroupSection
          group="waiting"
          items={groups.waiting}
          emptyText={isIncomplete ? "Nothing so far." : "You're not waiting on anyone."}
        />
        {groups.draft.length > 0 && <GroupSection group="draft" items={groups.draft} />}
      </InboxLayout>
      <OlderItems />
    </>
  );
}
