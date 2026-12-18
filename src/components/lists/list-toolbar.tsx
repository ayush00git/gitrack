"use client";

import { SearchIcon, SortDescIcon, XCircleFillIcon } from "@primer/octicons-react";
import { ActionList, ActionMenu, TextInput } from "@primer/react";
import { MAX_SEARCH_LENGTH } from "@/lib/filters/url-state";
import type { ListNavigation, ListQuery } from "./use-list-navigation";

export interface SortOption<Sort extends string> {
  value: Sort;
  label: string;
}

interface ListToolbarProps<Query extends ListQuery> {
  navigation: ListNavigation<Query>;
  searchLabel: string;
  sort: Query["sort"];
  sortOptions: SortOption<Query["sort"]>[];
  /** Extra filters, between search and sort. */
  children?: React.ReactNode;
}

export function ListToolbar<Query extends ListQuery>({
  navigation,
  searchLabel,
  sort,
  sortOptions,
  children,
}: ListToolbarProps<Query>) {
  const currentSort = sortOptions.find((option) => option.value === sort)?.label;
  return (
    <div className="mb-4 flex flex-wrap items-center gap-2">
      <form
        role="search"
        className="w-full min-w-0 md:w-auto md:flex-1"
        onSubmit={(event) => {
          event.preventDefault();
          navigation.submitSearch();
        }}
      >
        <TextInput
          block
          aria-label={searchLabel}
          placeholder={searchLabel}
          leadingVisual={SearchIcon}
          value={navigation.searchText}
          onChange={(event) => navigation.setSearchText(event.target.value)}
          maxLength={MAX_SEARCH_LENGTH}
          autoComplete="off"
          spellCheck={false}
          enterKeyHint="search"
          trailingAction={
            navigation.searchText ? (
              <TextInput.Action
                icon={XCircleFillIcon}
                aria-label="Clear search"
                onClick={(event) => {
                  navigation.setSearchText("");
                  // This button is about to disappear; keep focus in the field.
                  event.currentTarget.closest("form")?.querySelector("input")?.focus();
                }}
              />
            ) : undefined
          }
        />
      </form>
      {children}
      <ActionMenu>
        <ActionMenu.Button leadingVisual={SortDescIcon}>
          <span className="sr-only">Sort: </span>
          {currentSort}
        </ActionMenu.Button>
        <ActionMenu.Overlay width="medium" align="end">
          <ActionList selectionVariant="single">
            {sortOptions.map(({ value, label }) => (
              <ActionList.Item
                key={value}
                selected={value === sort}
                onSelect={() => navigation.navigate({ sort: value } as Partial<Query>)}
              >
                {label}
              </ActionList.Item>
            ))}
          </ActionList>
        </ActionMenu.Overlay>
      </ActionMenu>
    </div>
  );
}
