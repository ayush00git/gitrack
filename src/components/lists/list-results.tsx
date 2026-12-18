"use client";

import { DownloadIcon, type Icon, SearchIcon } from "@primer/octicons-react";
import { AriaStatus, Button } from "@primer/react";
import type { UseQueryResult } from "@tanstack/react-query";
import { useRef } from "react";
import { ItemListSkeleton } from "@/components/ui/item-row";
import { OlderItems } from "@/components/sync/older-items";
import { EmptyState, ErrorState } from "@/components/ui/page-states";
import { pluralize } from "@/lib/format";
import { useSyncStatus } from "@/lib/sync/use-sync-status";
import type { Paginated } from "@/types/domain";
import { FilterLink } from "./filter-link";
import { ListPagination } from "./list-pagination";
import type { ListNavigation, ListQuery } from "./use-list-navigation";

interface EmptyText {
  title: string;
  description?: string;
}

interface ListResultsProps<T, Query extends ListQuery> {
  result: UseQueryResult<Paginated<T>, Error>;
  navigation: ListNavigation<Query>;
  noun: string;
  nounPlural?: string;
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
export function ListResults<T, Query extends ListQuery>({
  result,
  navigation,
  noun,
  nounPlural = `${noun}s`,
  icon,
  empty,
  noMatches,
  clearFilters,
  children,
}: ListResultsProps<T, Query>) {
  const sync = useSyncStatus();
  const region = useRef<HTMLDivElement>(null);
  const { data, isPlaceholderData } = result;

  function renderContent() {
    if (!data) {
      if (result.isError) return <ErrorState error={result.error} onRetry={() => void result.refetch()} />;
      return <ItemListSkeleton />;
    }

    if (data.items.length > 0) {
      return (
        <>
          {children(data.items)}
          <ListPagination
            page={data.page}
            pageSize={data.pageSize}
            total={data.total}
            noun={noun}
            nounPlural={nounPlural}
            navigation={navigation}
          />
        </>
      );
    }

    // An empty previous page says nothing about the one being loaded, and before
    // the sync status is known, "nothing here" could be wrong.
    if (isPlaceholderData || sync.isPending) return <ItemListSkeleton />;

    if (data.total > 0) {
      const lastPage = Math.ceil(data.total / data.pageSize);
      return (
        <EmptyState
          icon={icon}
          title={`There is no page ${data.page}`}
          action={
            <Button as={FilterLink<Query>} navigation={navigation} change={{ page: lastPage } as Partial<Query>}>
              {lastPage === 1 ? "Go to the first page" : `Go to page ${lastPage}, the last one`}
            </Button>
          }
        >
          This list has {pluralize(data.total, noun, nounPlural)} on {pluralize(lastPage, "page")}.
        </EmptyState>
      );
    }

    if (sync.data?.isFirstImport) {
      // The notice above says an import is running, and the newest items arrive within seconds.
      if (sync.data.status !== "error") return <ItemListSkeleton />;
      return (
        <EmptyState icon={DownloadIcon} title="The first import didn't finish">
          Your {nounPlural} show up here once an import succeeds.
        </EmptyState>
      );
    }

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
        {data && !isPlaceholderData && `${pluralize(data.total, noun, nounPlural)} found`}
      </AriaStatus>
      <div
        ref={region}
        tabIndex={-1}
        role="region"
        aria-label="Results"
        aria-busy={isBusy || result.isPending}
        // The delay keeps fast responses from flickering.
        className={`outline-none transition-opacity ${isBusy ? "opacity-60 delay-150" : ""}`}
      >
        {renderContent()}
      </div>
      {data && <OlderItems />}
    </>
  );
}
