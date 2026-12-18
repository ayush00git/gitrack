"use client";

import {
  GitMergeIcon,
  GitPullRequestClosedIcon,
  GitPullRequestIcon,
  IssueClosedIcon,
  IssueOpenedIcon,
  MarkGithubIcon,
  RepoIcon,
} from "@primer/octicons-react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { ItemList } from "@/components/ui/item-row";
import { PageTitle } from "@/components/ui/page-title";
import { TimeAgo } from "@/components/ui/time-ago";
import { apiFetch } from "@/lib/api/client";
import { repoPath } from "@/lib/filters/repo-path";
import { toQueryString } from "@/lib/filters/url-state";
import { pluralize } from "@/lib/format";
import { queryKeys } from "@/lib/query/keys";
import type { Paginated, RepoQuery, RepositorySummary } from "@/types/domain";
import { AvailabilityNote, StatusText } from "./item-meta";
import { ListResults } from "./list-results";
import { ListToolbar, type SortOption } from "./list-toolbar";
import { useListNavigation } from "./use-list-navigation";

const SORT_OPTIONS: SortOption<RepoQuery["sort"]>[] = [
  { value: "activity-desc", label: "Recent activity" },
  { value: "name-asc", label: "Name" },
  { value: "open-desc", label: "Most open pull requests" },
  { value: "merged-desc", label: "Most merged pull requests" },
];

export function RepositoryList({ query }: { query: RepoQuery }) {
  const navigation = useListNavigation("/repositories", query);
  const result = useQuery({
    queryKey: queryKeys.repositories(query),
    queryFn: ({ signal }) =>
      apiFetch<Paginated<RepositorySummary>>(`/api/repositories${toQueryString(query)}`, { signal }),
    placeholderData: keepPreviousData,
  });

  return (
    <>
      <PageTitle>Repositories</PageTitle>
      <ListToolbar
        navigation={navigation}
        searchLabel="Search repositories"
        sort={query.sort}
        sortOptions={SORT_OPTIONS}
      />
      <ListResults
        result={result}
        navigation={navigation}
        noun="repository"
        nounPlural="repositories"
        icon={RepoIcon}
        empty={{
          title: "No repositories yet",
          description: "Public repositories where you've opened a pull request or issue show up here.",
        }}
        noMatches={query.search ? { title: "No repositories match", description: "Try a different name." } : undefined}
        clearFilters={{ search: undefined }}
      >
        {(items) => (
          <ItemList label="Repositories">
            {items.map((item) => (
              <RepositoryRow key={item.id} item={item} />
            ))}
          </ItemList>
        )}
      </ListResults>
    </>
  );
}

/** Laid out like ItemRow, whose skeleton it shares, but the main link stays in gitrack. */
function RepositoryRow({ item }: { item: RepositorySummary }) {
  const { repo, pullRequests, issues } = item;
  const hasPullRequests = pullRequests.open + pullRequests.merged + pullRequests.closed > 0;
  const hasIssues = issues.open + issues.closed > 0;
  return (
    <li className="relative flex gap-3 rounded-md px-2 py-3 hover:bg-hover sm:px-3">
      <span className="flex h-6 shrink-0 items-center text-fg-muted">
        <RepoIcon />
      </span>
      <div className="min-w-0 flex-1">
        <Link
          href={repoPath(repo.nameWithOwner, { hasPullRequests, hasIssues })}
          prefetch={false}
          className="text-base font-semibold text-fg [overflow-wrap:anywhere] before:absolute before:inset-0 before:rounded-md hover:text-accent"
        >
          {repo.nameWithOwner}
        </Link>
        <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-fg-muted">
          {hasPullRequests && (
            <>
              <span className="sr-only">Pull requests:</span>
              <StatusText icon={GitPullRequestIcon} className="text-open" label={`${count(pullRequests.open)} open`} />
              <StatusText icon={GitMergeIcon} className="text-done" label={`${count(pullRequests.merged)} merged`} />
              <StatusText
                icon={GitPullRequestClosedIcon}
                className="text-closed"
                label={`${count(pullRequests.closed)} closed`}
              />
            </>
          )}
          {hasIssues && (
            <>
              <StatusText icon={IssueOpenedIcon} className="text-open" label={pluralize(issues.open, "open issue")} />
              <StatusText
                icon={IssueClosedIcon}
                className="text-done"
                label={pluralize(issues.closed, "closed issue")}
              />
            </>
          )}
          <span>
            Active <TimeAgo date={item.lastActivityAt} />
          </span>
          <AvailabilityNote isUnavailable={repo.isUnavailable} isArchived={repo.isArchived} />
        </div>
      </div>
      {!repo.isUnavailable && (
        <a
          href={repo.url}
          className="relative z-1 flex h-6 shrink-0 items-center gap-1 text-xs text-fg-muted hover:text-accent"
        >
          <MarkGithubIcon size={14} />
          GitHub
          <span className="sr-only">: {repo.nameWithOwner}</span>
        </a>
      )}
    </li>
  );
}

const count = (value: number) => value.toLocaleString("en");
