"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { changeQuery, normalizeSearch, toQueryString } from "@/lib/filters/url-state";
import type { IssueQuery, PullRequestQuery, RepoQuery } from "@/types/domain";

const SEARCH_DEBOUNCE_MS = 250;

export type ListQuery = PullRequestQuery | IssueQuery | RepoQuery;

export interface ListNavigation<Query extends ListQuery> {
  searchText: string;
  /** True from a navigation's start until its results are on screen. */
  isPending: boolean;
  /** Updates the input at once and the URL after a pause, without adding history entries. */
  setSearchText: (text: string) => void;
  /** Puts typed text in the URL without waiting for the pause. */
  submitSearch: () => void;
  /** Applies a change on top of everything chosen so far, including text still waiting. */
  navigate: (change: Partial<Query>) => void;
  hrefFor: (change: Partial<Query>) => string;
}

/**
 * Keeps a list's filters in the URL. `query` is what the URL says now; `target`
 * is what the user last asked for, which runs ahead of it while they type.
 */
export function useListNavigation<Query extends ListQuery>(pathname: string, query: Query): ListNavigation<Query> {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [target, setTarget] = useState(query);
  const [searchText, setText] = useState(query.search ?? "");
  const [isWaiting, setIsWaiting] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => () => clearTimeout(timer.current), []);

  const urlKey = toQueryString(query);
  const [seenKey, setSeenKey] = useState(urlKey);
  if (urlKey !== seenKey) {
    setSeenKey(urlKey);
    // Only a change we didn't ask for (back, forward, a link elsewhere) may replace the typed text.
    if (urlKey !== toQueryString(target) && !isPending && !isWaiting) {
      setTarget(query);
      setText(query.search ?? "");
    }
  }

  function go(next: Query, method: "push" | "replace") {
    clearTimeout(timer.current);
    setIsWaiting(false);
    setTarget(next);
    const nextKey = toQueryString(next);
    if (nextKey === urlKey && !isPending) return;
    startTransition(() => router[method](pathname + nextKey, { scroll: method === "push" }));
  }

  function setSearchText(text: string) {
    setText(text);
    const search = normalizeSearch(text);
    if (search === target.search) return;
    const next: Query = { ...target, search, page: 1 };
    setTarget(next);
    setIsWaiting(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => go(next, "replace"), SEARCH_DEBOUNCE_MS);
  }

  return {
    searchText,
    isPending,
    setSearchText,
    submitSearch: () => {
      if (isWaiting) go(target, "replace");
    },
    navigate: (change) => {
      if ("search" in change) setText(change.search ?? "");
      go(changeQuery(target, change), "push");
    },
    hrefFor: (change) => pathname + toQueryString(changeQuery(query, change)),
  };
}
