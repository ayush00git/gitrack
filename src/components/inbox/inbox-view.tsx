"use client";

import { GitPullRequestIcon } from "@primer/octicons-react";
import { CounterLabel } from "@primer/react";
import { useQuery } from "@tanstack/react-query";
import { ItemList } from "@/components/ui/item-row";
import { EmptyState, ErrorState } from "@/components/ui/page-states";
import { apiFetch } from "@/lib/api/client";
import type { InboxGroup } from "@/lib/inbox/classify";
import { groupInbox, type InboxItem } from "@/lib/inbox/group";
import { queryKeys } from "@/lib/query/keys";
import { useSyncStatus } from "@/lib/sync/use-sync-status";
import type { OpenPullRequest, SyncStatus } from "@/types/domain";
import { InboxRow } from "./inbox-row";
import { GROUP_TITLES, InboxSection, InboxSections } from "./inbox-section";
import { InboxSkeleton } from "./inbox-skeleton";

/** Queries are invalidated only when a sync ends, so poll to fill in during the first import. */
const IMPORT_POLL_MS = 3_000;

export function InboxView() {
  const sync = useSyncStatus();
  const importing = isImporting(sync.data);
  const inbox = useQuery({
    queryKey: queryKeys.inbox,
    queryFn: ({ signal }) => apiFetch<OpenPullRequest[]>("/api/inbox", { signal }),
    select: groupInbox,
    refetchInterval: importing ? IMPORT_POLL_MS : false,
  });

  // Data already on screen stays there when a background refetch fails.
  if (!inbox.data) {
    if (inbox.isError) return <ErrorState error={inbox.error} onRetry={() => void inbox.refetch()} />;
    return <InboxSkeleton />;
  }

  const { needs_you: needsYou, waiting, draft: drafts } = inbox.data;
  const incomplete = sync.data?.isFirstImport ?? false;

  if (needsYou.length + waiting.length + drafts.length === 0) {
    // Until the sync status is known, "nothing" might only mean "not imported yet".
    if (sync.isPending) return <InboxSkeleton />;
    return <NoOpenPullRequests importing={importing} incomplete={incomplete} />;
  }

  return (
    <InboxSections>
      {incomplete && (
        <p className="text-sm text-fg-muted">
          {importing
            ? "Still importing from GitHub. More pull requests may appear here."
            : "The first import hasn't finished, so some pull requests may be missing."}
        </p>
      )}
      <GroupSection
        group="needs_you"
        items={needsYou}
        emptyText={incomplete ? "Nothing here so far." : "Nothing needs you right now."}
      />
      <GroupSection
        group="waiting"
        items={waiting}
        emptyText={incomplete ? "Nothing here so far." : "You're not waiting on anyone."}
      />
      {drafts.length > 0 && <GroupSection group="draft" items={drafts} />}
    </InboxSections>
  );
}

/** A failed first import is incomplete, but it isn't running. */
function isImporting(sync: SyncStatus | undefined): boolean {
  return sync !== undefined && sync.isFirstImport && sync.status !== "error";
}

/** Shows every item: a long group is never cut short or collapsed. */
function GroupSection({ group, items, emptyText }: { group: InboxGroup; items: InboxItem[]; emptyText?: string }) {
  return (
    <InboxSection group={group} count={<CounterLabel>{items.length}</CounterLabel>}>
      {items.length > 0 ? (
        <ItemList label={GROUP_TITLES[group]}>
          {items.map((item) => (
            <InboxRow key={item.pullRequest.id} item={item} />
          ))}
        </ItemList>
      ) : (
        <p className="text-sm text-fg-muted">{emptyText}</p>
      )}
    </InboxSection>
  );
}

function NoOpenPullRequests({ importing, incomplete }: { importing: boolean; incomplete: boolean }) {
  if (importing) {
    return (
      <EmptyState icon={GitPullRequestIcon} title="Importing your pull requests">
        Open ones appear here as they come in from GitHub.
      </EmptyState>
    );
  }
  if (incomplete) {
    return (
      <EmptyState icon={GitPullRequestIcon} title="Your pull requests aren't imported yet">
        The first import didn&apos;t finish. Refresh to try again.
      </EmptyState>
    );
  }
  return (
    <EmptyState icon={GitPullRequestIcon} title="No open pull requests">
      Pull requests you open in public repositories appear here.
    </EmptyState>
  );
}
