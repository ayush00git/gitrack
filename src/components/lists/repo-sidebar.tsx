"use client";

import { SkeletonBox } from "@primer/react";
import type { IssueQuery, PullRequestQuery, RepoCount } from "@/types/domain";
import { FilterLink } from "./filter-link";
import type { ListNavigation } from "./use-list-navigation";

interface WithRepoSidebarProps<Query extends PullRequestQuery | IssueQuery> {
  navigation: ListNavigation<Query>;
  /** Undefined while loading. */
  repos: RepoCount[] | undefined;
  current: string | undefined;
  children: React.ReactNode;
}

/**
 * On wide screens, one-click repo filters beside the list. Narrow screens use the
 * repository menu in the toolbar, which has every repo.
 */
export function WithRepoSidebar<Query extends PullRequestQuery | IssueQuery>({
  navigation,
  repos,
  current,
  children,
}: WithRepoSidebarProps<Query>) {
  return (
    <div className="xl:grid xl:grid-cols-[15rem_minmax(0,1fr)] xl:gap-8">
      <nav aria-label="Filter by repository" className="hidden xl:block">
        <h2 className="mb-1 flex h-8 items-center px-2 text-xs font-semibold text-fg-muted">Top repositories</h2>
        {repos ? (
          <ul className="space-y-px">
            <li>
              <RepoLink navigation={navigation} repo={undefined} isCurrent={!current}>
                All repositories
              </RepoLink>
            </li>
            {repos.map(({ name, count }) => (
              <li key={name}>
                <RepoLink navigation={navigation} repo={name} isCurrent={name.toLowerCase() === current?.toLowerCase()}>
                  <span className="min-w-0 flex-1 truncate" title={name}>
                    {name}
                  </span>
                  <span className="text-xs text-fg-muted">{count.toLocaleString("en")}</span>
                </RepoLink>
              </li>
            ))}
          </ul>
        ) : (
          <div aria-hidden className="space-y-px">
            {Array.from({ length: 8 }, (_, index) => (
              <div key={index} className="flex h-8 items-center px-2">
                <SkeletonBox width={`${[70, 55, 80, 62][index % 4]}%`} height="14px" />
              </div>
            ))}
          </div>
        )}
      </nav>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

function RepoLink<Query extends PullRequestQuery | IssueQuery>({
  navigation,
  repo,
  isCurrent,
  children,
}: {
  navigation: ListNavigation<Query>;
  repo: string | undefined;
  isCurrent: boolean;
  children: React.ReactNode;
}) {
  return (
    <FilterLink
      navigation={navigation}
      change={{ repo } as Partial<Query>}
      aria-current={isCurrent ? "true" : undefined}
      className="flex h-8 items-center gap-2 rounded-md px-2 text-fg hover:bg-hover hover:no-underline aria-[current]:bg-hover aria-[current]:font-semibold"
    >
      {children}
    </FilterLink>
  );
}
