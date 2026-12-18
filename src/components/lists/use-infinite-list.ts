"use client";

import { keepPreviousData, type QueryKey, useInfiniteQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { apiFetch } from "@/lib/api/client";
import { getNextPage } from "@/lib/filters/pages";
import { toQueryString } from "@/lib/filters/url-state";
import type { ItemList } from "@/types/domain";
import type { ListQuery } from "./use-list-navigation";

/** A list that fetches its next page from our API when asked to. */
export function useInfiniteList<T extends { id: string }, State extends string>(
  queryKey: QueryKey,
  path: string,
  query: ListQuery,
) {
  const result = useInfiniteQuery({
    queryKey,
    queryFn: ({ signal, pageParam }) =>
      apiFetch<ItemList<T, State>>(`${path}${toQueryString({ ...query, page: pageParam })}`, { signal }),
    initialPageParam: 1,
    getNextPageParam: getNextPage,
    placeholderData: keepPreviousData,
  });

  const pages = result.data?.pages;
  // A sync can push an item from one page to the next between two requests.
  const items = useMemo(
    () => pages && [...new Map(pages.flatMap((page) => page.items).map((item) => [item.id, item])).values()],
    [pages],
  );
  // The newest page knows best how many there are now.
  return { ...result, items, latest: pages?.at(-1) };
}

export type InfiniteList<T extends { id: string }> = ReturnType<typeof useInfiniteList<T, string>>;
