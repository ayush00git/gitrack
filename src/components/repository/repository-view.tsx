"use client";

import { MarkGithubIcon, RepoIcon } from "@primer/octicons-react";
import { LinkButton } from "@primer/react";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { blockOf } from "@/components/inbox/repo-tile";
import { GroupSection } from "@/components/inbox/inbox-section";
import { AvailabilityNote } from "@/components/lists/item-meta";
import { IssueRow, PullRequestRow } from "@/components/lists/item-rows";
import { ItemList } from "@/components/ui/item-row";
import { OlderItems } from "@/components/sync/older-items";
import { EmptyState, ErrorState } from "@/components/ui/page-states";
import { PageTitle } from "@/components/ui/page-title";
import { Section } from "@/components/ui/section";
import { apiFetch } from "@/lib/api/client";
import { repoPath } from "@/lib/filters/repo-path";
import { pluralize } from "@/lib/format";
import { groupInbox } from "@/lib/inbox/group";
import { queryKeys } from "@/lib/query/keys";
import { stagger } from "@/lib/stagger";
import { isImporting } from "@/lib/sync/auto-sync";
import { useSyncStatus } from "@/lib/sync/use-sync-status";
import type { RepositoryOverview } from "@/types/domain";
import { RepositoryBreadcrumb } from "./repository-breadcrumb";
import { RepositorySkeleton } from "./repository-skeleton";

/** On its own page, or in a window over the inbox, where the way back is the close button. */
export function RepositoryView({ name, isWindow = false }: { name: string; isWindow?: boolean }) {
  const sync = useSyncStatus();
  const result = useQuery({
    queryKey: queryKeys.repository(name),
    // A repo without anything in it is an answer, not an error.
    queryFn: ({ signal }) => apiFetch<RepositoryOverview | null>(`/api${repoPath(name)}`, { signal }),
  });

  if (result.data) return <Overview overview={result.data} isWindow={isWindow} />;

  let content: React.ReactNode;
  if (result.isError) content = <ErrorState error={result.error} onRetry={() => void result.refetch()} />;
  else if (result.isPending || (sync.data && isImporting(sync.data))) return <RepositorySkeleton name={name} isWindow={isWindow} />;
  else {
    content = (
      <EmptyState
        icon={RepoIcon}
        title="Nothing to show for this repository"
        action={<Link href="/repositories">Choose repositories</Link>}
      >
        Either it isn&apos;t one of the repositories you chose, or you have nothing recent in it.
      </EmptyState>
    );
  }
  return (
    <>
      {!isWindow && <RepositoryBreadcrumb />}
      <PageTitle>{name}</PageTitle>
      {content}
      <OlderItems />
    </>
  );
}

function Overview({ overview, isWindow }: { overview: RepositoryOverview; isWindow: boolean }) {
  const { repo, pullRequests, issues } = overview.summary;
  const groups = groupInbox(overview.openPullRequests);
  const finishedCount = pullRequests.merged + pullRequests.closed;
  const list = (page: "pulls" | "issues", state?: string) =>
    `/${page}?${state ? `state=${state}&` : ""}repo=${repo.nameWithOwner}`;

  return (
    <>
      {!isWindow && <RepositoryBreadcrumb />}
      <header className={`rise mb-12 flex flex-wrap items-end justify-between gap-6 rounded-block p-6 md:p-10 ${blockOf(Object.values(groups).flat())}`}>
        <div className="min-w-0">
          <h1 className="font-semibold tracking-tight [overflow-wrap:anywhere]">
            <span className="block text-lg font-normal tracking-normal text-fg-muted">
              {repo.nameWithOwner.split("/")[0]}
            </span>
            <span className="text-hero">{repo.nameWithOwner.split("/")[1]}</span>
          </h1>
          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-base text-fg-muted">
            <span>
              {pluralize(pullRequests.open + finishedCount, "pull request")}, {pullRequests.merged.toLocaleString("en")}{" "}
              merged
            </span>
            <span>{pluralize(issues.open + issues.closed, "issue")}</span>
            <AvailabilityNote isUnavailable={repo.isUnavailable} isArchived={repo.isArchived} />
          </div>
        </div>
        {!repo.isUnavailable && (
          <LinkButton href={repo.url} leadingVisual={MarkGithubIcon} variant="primary">
            Open on GitHub
          </LinkButton>
        )}
      </header>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-10 lg:grid-cols-2 lg:gap-16">
        <div style={stagger(3)} className="rise flex min-w-0 flex-col gap-10">
          {overview.openPullRequests.length === 0 && (
            <Section title="Open pull requests" count={0}>
              <p className="text-sm text-fg-muted">You have no open pull requests here.</p>
            </Section>
          )}
          {(["needs_you", "waiting", "draft"] as const).map(
            (group) =>
              groups[group].length > 0 && <GroupSection key={group} group={group} items={groups[group]} showRepo={false} />,
          )}
          {finishedCount > 0 && (
            <Section
              title="Merged and closed"
              count={finishedCount}
              more={{
                href: list("pulls", pullRequests.merged > 0 ? "merged" : "closed"),
                label: pullRequests.merged > 0 ? "View merged" : "View closed",
              }}
            >
              <ItemList label="Merged and closed pull requests">
                {overview.finishedPullRequests.map((item) => (
                  <PullRequestRow key={item.id} item={item} isCompact />
                ))}
              </ItemList>
            </Section>
          )}
        </div>

        <div style={stagger(5)} className="rise flex min-w-0 flex-col gap-10">
          <Section
            title="Open issues"
            count={issues.open}
            more={issues.open > 0 ? { href: list("issues"), label: "View all" } : undefined}
          >
            {issues.open > 0 ? (
              <ItemList label="Open issues">
                {overview.openIssues.map((item) => (
                  <IssueRow key={item.id} item={item} isCompact />
                ))}
              </ItemList>
            ) : (
              <p className="text-sm text-fg-muted">You have no open issues here.</p>
            )}
          </Section>
          {issues.closed > 0 && (
            <Section
              title="Closed issues"
              count={issues.closed}
              more={{ href: list("issues", "closed"), label: "View all" }}
            >
              <ItemList label="Closed issues">
                {overview.closedIssues.map((item) => (
                  <IssueRow key={item.id} item={item} isCompact />
                ))}
              </ItemList>
            </Section>
          )}
        </div>
      </div>
      <OlderItems />
    </>
  );
}
