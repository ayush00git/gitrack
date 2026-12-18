"use client";

import { GitMergeIcon, GitPullRequestClosedIcon, GitPullRequestIcon } from "@primer/octicons-react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { ItemList, ItemRow } from "@/components/ui/item-row";
import { PageTitle } from "@/components/ui/page-title";
import { PullRequestStateIcon } from "@/components/ui/state-icon";
import { apiFetch } from "@/lib/api/client";
import { toQueryString } from "@/lib/filters/url-state";
import { queryKeys } from "@/lib/query/keys";
import type { PullRequest, PullRequestList as PullRequestListData, PullRequestQuery } from "@/types/domain";
import { describeNoMatches } from "./describe-no-matches";
import { AvailabilityNote, LinkedRefs, StatusText, UpdatedAt } from "./item-meta";
import { ITEM_SORT_OPTIONS } from "./item-sort-options";
import { ListResults } from "./list-results";
import { ListToolbar } from "./list-toolbar";
import { checksVisual, reviewVisual } from "./pull-request-status";
import { RepoFilter } from "./repo-filter";
import { type StateTab, StateTabs } from "./state-tabs";
import { useListNavigation } from "./use-list-navigation";

const TABS: StateTab<PullRequestQuery["state"]>[] = [
  { state: "OPEN", label: "Open", icon: GitPullRequestIcon },
  { state: "MERGED", label: "Merged", icon: GitMergeIcon },
  { state: "CLOSED", label: "Closed", icon: GitPullRequestClosedIcon },
];

export function PullRequestList({ query }: { query: PullRequestQuery }) {
  const navigation = useListNavigation("/pulls", query);
  const result = useQuery({
    queryKey: queryKeys.pulls(query),
    queryFn: ({ signal }) => apiFetch<PullRequestListData>(`/api/pulls${toQueryString(query)}`, { signal }),
    placeholderData: keepPreviousData,
  });
  const counts = result.data?.counts;
  const hasAny = TABS.some(({ state }) => counts?.[state]);

  return (
    <>
      <PageTitle>Pull requests</PageTitle>
      <ListToolbar
        navigation={navigation}
        searchLabel="Search pull requests"
        sort={query.sort}
        sortOptions={ITEM_SORT_OPTIONS}
      >
        <RepoFilter repo={query.repo} onChange={(repo) => navigation.navigate({ repo })} />
      </ListToolbar>
      <StateTabs tabs={TABS} current={query.state} counts={counts} navigation={navigation} />
      <ListResults
        result={result}
        navigation={navigation}
        noun="pull request"
        icon={GitPullRequestIcon}
        empty={
          hasAny
            ? { title: `No ${query.state.toLowerCase()} pull requests` }
            : {
                title: "No pull requests yet",
                description: "Pull requests you open in public GitHub repositories show up here.",
              }
        }
        noMatches={describeNoMatches(query, "pull requests", TABS, counts)}
        clearFilters={{ search: undefined, repo: undefined }}
      >
        {(items) => (
          <ItemList label="Pull requests">
            {items.map((item) => (
              <PullRequestRow key={item.id} item={item} />
            ))}
          </ItemList>
        )}
      </ListResults>
    </>
  );
}

function PullRequestRow({ item }: { item: PullRequest }) {
  const review = reviewVisual(item);
  const checks = checksVisual(item);
  return (
    <ItemRow
      icon={<PullRequestStateIcon state={item.state} isDraft={item.isDraft} />}
      repo={item.repo.nameWithOwner}
      number={item.number}
      title={item.title}
      href={item.url}
      meta={
        <>
          {item.state === "OPEN" && item.isDraft && <span>Draft</span>}
          {review && <StatusText {...review} />}
          {checks && <StatusText {...checks} />}
          <LinkedRefs
            kind="issue"
            refs={item.linkedIssues}
            count={item.linkedIssuesCount}
            repo={item.repo.nameWithOwner}
          />
          <UpdatedAt date={item.updatedAt} />
          <AvailabilityNote isUnavailable={item.isUnavailable} isArchived={item.repo.isArchived} />
        </>
      }
    />
  );
}
