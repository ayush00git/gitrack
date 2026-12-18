"use client";

import { GitMergeIcon, GitPullRequestClosedIcon, GitPullRequestIcon } from "@primer/octicons-react";
import Link from "next/link";
import { ItemList } from "@/components/ui/item-row";
import { PageTitle } from "@/components/ui/page-title";
import { repoPath } from "@/lib/filters/repo-path";
import { queryKeys } from "@/lib/query/keys";
import type { PullRequest, PullRequestQuery, PullRequestState } from "@/types/domain";
import { describeNoMatches } from "./describe-no-matches";
import { PullRequestRow } from "./item-rows";
import { ITEM_SORT_OPTIONS } from "./item-sort-options";
import { ListResults } from "./list-results";
import { ListToolbar } from "./list-toolbar";
import { RepoFilter } from "./repo-filter";
import { WithRepoSidebar } from "./repo-sidebar";
import { type StateTab, StateTabs } from "./state-tabs";
import { useInfiniteList } from "./use-infinite-list";
import { useListNavigation } from "./use-list-navigation";

const TABS: StateTab<PullRequestQuery["state"]>[] = [
  { state: "OPEN", label: "Open", icon: GitPullRequestIcon },
  { state: "MERGED", label: "Merged", icon: GitMergeIcon },
  { state: "CLOSED", label: "Closed", icon: GitPullRequestClosedIcon },
];

export function PullRequestList({ query }: { query: PullRequestQuery }) {
  const navigation = useListNavigation("/pulls", query);
  const list = useInfiniteList<PullRequest, PullRequestState>(queryKeys.pulls(query), "/api/pulls", query);
  const counts = list.latest?.counts;
  const hasAny = TABS.some(({ state }) => counts?.[state]);

  return (
    <>
      <PageTitle
        actions={query.repo && <Link href={repoPath(query.repo)}>Everything in {query.repo}</Link>}
      >
        Pull requests
      </PageTitle>
      <ListToolbar
        navigation={navigation}
        searchLabel="Search pull requests"
        sort={query.sort}
        sortOptions={ITEM_SORT_OPTIONS}
      >
        <RepoFilter repo={query.repo} onChange={(repo) => navigation.navigate({ repo })} />
      </ListToolbar>
      <WithRepoSidebar navigation={navigation} repos={list.latest?.topRepos} current={query.repo}>
        <StateTabs tabs={TABS} current={query.state} counts={counts} navigation={navigation} />
        <ListResults
          list={list}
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
      </WithRepoSidebar>
    </>
  );
}
