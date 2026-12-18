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
    <nav aria-label="Filter by state" className="mb-4">
      <ul className="flex flex-wrap gap-x-6 gap-y-1">
        {tabs.map(({ state, label, icon: TabIcon }) => {
          const count = counts?.[state];
          return (
            <li key={state}>
              <FilterLink
                navigation={navigation}
                change={{ state } as Partial<Query>}
                aria-current={state === current ? "page" : undefined}
                className="flex items-center gap-2 border-b-[3px] border-transparent py-1 text-lg text-fg-muted hover:text-fg hover:no-underline aria-[current]:border-ink aria-[current]:font-semibold aria-[current]:text-fg"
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
