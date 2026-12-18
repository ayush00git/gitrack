"use client";

import { type Icon, SearchIcon } from "@primer/octicons-react";
import { AriaStatus, Button } from "@primer/react";
import { useRef } from "react";
import { ItemListSkeleton } from "@/components/ui/item-row";
import { OlderItems } from "@/components/sync/older-items";
import { NoReposChosen } from "@/components/repos/no-repos-chosen";
import { EmptyState, ErrorState } from "@/components/ui/page-states";
import { pluralize } from "@/lib/format";
import { isImporting } from "@/lib/sync/auto-sync";
import { useSyncStatus } from "@/lib/sync/use-sync-status";
import { LoadMore } from "./load-more";
import type { InfiniteList } from "./use-infinite-list";
import type { ListNavigation, ListQuery } from "./use-list-navigation";

interface EmptyText {
  title: string;
  description?: string;
}

interface ListResultsProps<T extends { id: string }, Query extends ListQuery> {
  list: InfiniteList<T>;
  navigation: ListNavigation<Query>;
  noun: string;
  icon: Icon;
  /** Nothing to show, and no search or repo filter is hiding anything. */
  empty: EmptyText;
  /** Nothing matches the search or repo filter. Omit when neither is active. */
  noMatches: EmptyText | undefined;
  /** Removes the search and repo filter. */
  clearFilters: Partial<Query>;
  children: (items: T[]) => React.ReactNode;
}

/** The part of a list page below the filters, in whichever state it is. */
export function ListResults<T extends { id: string }, Query extends ListQuery>({
  list,
  navigation,
  noun,
  icon,
  empty,
  noMatches,
  clearFilters,
  children,
}: ListResultsProps<T, Query>) {
  const sync = useSyncStatus();
  const region = useRef<HTMLDivElement>(null);
  const { items, latest, isPlaceholderData, hasNextPage, isFetchingNextPage, isFetchNextPageError } = list;

  function renderContent() {
    if (!items) {
      if (list.isError) return <ErrorState error={list.error} onRetry={() => void list.refetch()} />;
      return <ItemListSkeleton />;
    }

    if (items.length > 0) {
      return (
        <>
          {children(items)}
          {hasNextPage && (
            <LoadMore
              isLoading={isFetchingNextPage}
              error={isFetchNextPageError ? list.error : null}
              onLoad={() => void list.fetchNextPage()}
            />
          )}
        </>
      );
    }

    // An empty previous page says nothing about the one being loaded, and before
    // the sync status is known, "nothing here" could be wrong.
    if (isPlaceholderData || sync.isPending) return <ItemListSkeleton />;

    if (sync.data?.selectedRepos === 0) return <NoReposChosen />;

    // The notice above says an import is running, and the newest items arrive within seconds.
    if (sync.data && isImporting(sync.data)) return <ItemListSkeleton />;

    if (noMatches) {
      return (
        <EmptyState
          icon={SearchIcon}
          title={noMatches.title}
          action={
            <Button
              onClick={() => {
                navigation.navigate(clearFilters);
                // This button is about to disappear.
                region.current?.focus({ preventScroll: true });
              }}
            >
              Clear filters
            </Button>
          }
        >
          {noMatches.description}
        </EmptyState>
      );
    }

    return (
      <EmptyState icon={icon} title={empty.title}>
        {empty.description}
      </EmptyState>
    );
  }

  const isBusy = navigation.isPending || isPlaceholderData;
  return (
    <>
      <AriaStatus className="sr-only">
        {latest && !isPlaceholderData && `${pluralize(latest.total, noun)} found`}
      </AriaStatus>
      <div
        ref={region}
        tabIndex={-1}
        role="region"
        aria-label="Results"
        aria-busy={isBusy || list.isPending}
        // The delay keeps fast responses from flickering.
        className={`outline-none transition-opacity ${isBusy ? "opacity-60 delay-150" : ""}`}
      >
        {renderContent()}
      </div>
      {items && !hasNextPage && <OlderItems />}
    </>
  );
}
