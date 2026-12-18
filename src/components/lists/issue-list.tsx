"use client";

import { IssueClosedIcon, IssueOpenedIcon } from "@primer/octicons-react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { ItemList } from "@/components/ui/item-row";
import { PageTitle } from "@/components/ui/page-title";
import { apiFetch } from "@/lib/api/client";
import { repoPath } from "@/lib/filters/repo-path";
import { toQueryString } from "@/lib/filters/url-state";
import { queryKeys } from "@/lib/query/keys";
import type { IssueList as IssueListData, IssueQuery } from "@/types/domain";
import { describeNoMatches } from "./describe-no-matches";
import { IssueRow } from "./item-rows";
import { ITEM_SORT_OPTIONS } from "./item-sort-options";
import { ListResults } from "./list-results";
import { ListToolbar } from "./list-toolbar";
import { RepoFilter } from "./repo-filter";
import { WithRepoSidebar } from "./repo-sidebar";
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
      <PageTitle
        actions={query.repo && <Link href={repoPath(query.repo)}>Everything in {query.repo}</Link>}
      >
        Issues
      </PageTitle>
      <ListToolbar
        navigation={navigation}
        searchLabel="Search issues"
        sort={query.sort}
        sortOptions={ITEM_SORT_OPTIONS}
      >
        <RepoFilter repo={query.repo} onChange={(repo) => navigation.navigate({ repo })} />
      </ListToolbar>
      <WithRepoSidebar navigation={navigation} repos={result.data?.topRepos} current={query.repo}>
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
      </WithRepoSidebar>
    </>
  );
}
