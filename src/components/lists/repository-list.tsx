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
  const counts = [
    { total: pullRequests.open, name: "open", icon: GitPullRequestIcon, className: "text-open" },
    { total: pullRequests.merged, name: "merged", icon: GitMergeIcon, className: "text-done" },
    { total: pullRequests.closed, name: "closed", icon: GitPullRequestClosedIcon, className: "text-closed" },
    { total: issues.open, name: "open issue", icon: IssueOpenedIcon, className: "text-open" },
    { total: issues.closed, name: "closed issue", icon: IssueClosedIcon, className: "text-done" },
  ];
  return (
    <li className="relative flex flex-wrap items-center gap-x-3 gap-y-0.5 rounded-md px-2 py-2.5 hover:bg-hover">
      <span className="flex h-[21px] shrink-0 items-center text-fg-muted">
        <RepoIcon />
      </span>
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3">
        <Link
          href={repoPath(repo.nameWithOwner)}
          prefetch={false}
          className="text-sm font-semibold text-fg [overflow-wrap:anywhere] before:absolute before:inset-0 before:rounded-md hover:text-accent"
        >
          {repo.nameWithOwner}
        </Link>
        <span className="flex flex-wrap gap-x-3 text-xs text-fg-muted">
          <AvailabilityNote isUnavailable={repo.isUnavailable} isArchived={repo.isArchived} />
        </span>
      </div>
      {/* Columns on wide screens, a second line on narrow ones. */}
      <div className="order-last flex basis-full flex-wrap gap-x-3 gap-y-1 pl-7 text-xs text-fg-muted lg:order-none lg:basis-auto lg:flex-nowrap lg:gap-x-4 lg:pl-0">
        {/* Zeros would drown the numbers that matter, so their columns stay empty. */}
        {counts.map(({ total, name, ...visual }) => {
          const isIssue = name.endsWith("issue");
          return (
            <span key={name} className={`${isIssue ? "lg:w-28" : "lg:w-20"} ${total === 0 ? "hidden lg:inline" : ""}`}>
              {total > 0 && (
                <>
                  <StatusText {...visual} label={isIssue ? pluralize(total, name) : `${total.toLocaleString("en")} ${name}`} />
                  {!isIssue && <span className="sr-only"> pull requests</span>}
                </>
              )}
            </span>
          );
        })}
        <span className="lg:w-28 lg:text-right">
          Active <TimeAgo date={item.lastActivityAt} />
        </span>
      </div>
      <div className="flex shrink-0 justify-end lg:w-16">
        {!repo.isUnavailable && (
          <a
            href={repo.url}
            className="relative z-1 flex h-[21px] items-center gap-1 text-xs text-fg-muted hover:text-accent"
          >
            <MarkGithubIcon size={14} />
            GitHub
            <span className="sr-only">: {repo.nameWithOwner}</span>
          </a>
        )}
      </div>
    </li>
  );
}
