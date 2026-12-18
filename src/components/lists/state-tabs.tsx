"use client";

import type { Icon } from "@primer/octicons-react";
import { SkeletonBox } from "@primer/react";
import type { IssueQuery, PullRequestQuery } from "@/types/domain";
import { FilterLink } from "./filter-link";
import type { ListNavigation } from "./use-list-navigation";

export interface StateTab<State extends string> {
  state: State;
  label: string;
  icon: Icon;
}

interface StateTabsProps<Query extends PullRequestQuery | IssueQuery> {
  tabs: StateTab<Query["state"]>[];
  current: Query["state"];
  counts: Partial<Record<Query["state"], number>> | undefined;
  navigation: ListNavigation<Query>;
}

export function StateTabs<Query extends PullRequestQuery | IssueQuery>({
  tabs,
  current,
  counts,
  navigation,
}: StateTabsProps<Query>) {
  return (
    <nav aria-label="Filter by state" className="mb-1 border-b border-line-muted pb-2">
      <ul className="-mx-2 flex flex-wrap">
        {tabs.map(({ state, label, icon: TabIcon }) => {
          const count = counts?.[state];
          return (
            <li key={state}>
              <FilterLink
                navigation={navigation}
                change={{ state } as Partial<Query>}
                aria-current={state === current ? "page" : undefined}
                className="flex h-8 items-center gap-1.5 rounded-md px-2 text-fg-muted hover:bg-hover hover:no-underline aria-[current]:font-semibold aria-[current]:text-fg"
              >
                <TabIcon />
                {label}
                {count === undefined ? (
                  <SkeletonBox width="16px" height="12px" />
                ) : (
                  <span className="tabular-nums">{count.toLocaleString("en")}</span>
                )}
              </FilterLink>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
