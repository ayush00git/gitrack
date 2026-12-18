"use client";

import { IssueClosedIcon, IssueOpenedIcon } from "@primer/octicons-react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { ItemList, ItemRow } from "@/components/ui/item-row";
import { PageTitle } from "@/components/ui/page-title";
import { IssueStateIcon, issueVisual } from "@/components/ui/state-icon";
import { apiFetch } from "@/lib/api/client";
import { toQueryString } from "@/lib/filters/url-state";
import { queryKeys } from "@/lib/query/keys";
import type { Issue, IssueList as IssueListData, IssueQuery } from "@/types/domain";
import { describeNoMatches } from "./describe-no-matches";
import { AvailabilityNote, LinkedRefs, UpdatedAt } from "./item-meta";
import { ITEM_SORT_OPTIONS } from "./item-sort-options";
import { ListResults } from "./list-results";
import { ListToolbar } from "./list-toolbar";
import { RepoFilter } from "./repo-filter";
import { type StateTab, StateTabs } from "./state-tabs";
import { useListNavigation } from "./use-list-navigation";

const TABS: StateTab<IssueQuery["state"]>[] = [
  { state: "OPEN", label: "Open", icon: IssueOpenedIcon },
  { state: "CLOSED", label: "Closed", icon: IssueClosedIcon },
];

export function IssueList({ query }: { query: IssueQuery }) {
  const navigation = useListNavigation("/issues", query);
  const result = useQuery({
    queryKey: queryKeys.issues(query),
    queryFn: ({ signal }) => apiFetch<IssueListData>(`/api/issues${toQueryString(query)}`, { signal }),
    placeholderData: keepPreviousData,
  });
  const counts = result.data?.counts;
  const hasAny = TABS.some(({ state }) => counts?.[state]);

  return (
    <>
      <PageTitle>Issues</PageTitle>
      <ListToolbar
        navigation={navigation}
        searchLabel="Search issues"
        sort={query.sort}
        sortOptions={ITEM_SORT_OPTIONS}
      >
        <RepoFilter repo={query.repo} onChange={(repo) => navigation.navigate({ repo })} />
      </ListToolbar>
      <StateTabs tabs={TABS} current={query.state} counts={counts} navigation={navigation} />
      <ListResults
        result={result}
        navigation={navigation}
        noun="issue"
        icon={IssueOpenedIcon}
        empty={
          hasAny
            ? { title: `No ${query.state.toLowerCase()} issues` }
            : { title: "No issues yet", description: "Issues you open in public GitHub repositories show up here." }
        }
        noMatches={describeNoMatches(query, "issues", TABS, counts)}
        clearFilters={{ search: undefined, repo: undefined }}
      >
        {(items) => (
          <ItemList label="Issues">
            {items.map((item) => (
              <IssueRow key={item.id} item={item} />
            ))}
          </ItemList>
        )}
      </ListResults>
    </>
  );
}

function IssueRow({ item }: { item: Issue }) {
  // Issues closed before GitHub recorded reasons have none, so don't claim one.
  const closedText =
    item.stateReason === "COMPLETED" ? "Closed as completed" : issueVisual(item.state, item.stateReason).label;
  return (
    <ItemRow
      icon={<IssueStateIcon state={item.state} stateReason={item.stateReason} />}
      repo={item.repo.nameWithOwner}
      number={item.number}
      title={item.title}
      href={item.url}
      meta={
        <>
          {item.state === "CLOSED" && <span>{closedText}</span>}
          <LinkedRefs
            kind="pull"
            refs={item.closingPullRequests}
            count={item.closingPullRequestsCount}
            repo={item.repo.nameWithOwner}
          />
          <UpdatedAt date={item.updatedAt} />
          <AvailabilityNote isUnavailable={item.isUnavailable} isArchived={item.repo.isArchived} />
        </>
      }
    />
  );
}
