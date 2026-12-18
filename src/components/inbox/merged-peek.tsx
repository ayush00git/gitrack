"use client";

import { GitMergeIcon } from "@primer/octicons-react";
import { SkeletonBox } from "@primer/react";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { TimeAgo } from "@/components/ui/time-ago";
import { apiFetch } from "@/lib/api/client";
import { parsePullRequestQuery, toQueryString } from "@/lib/filters/url-state";
import { queryKeys } from "@/lib/query/keys";
import type { PullRequestList } from "@/types/domain";

const ITEMS = 5;
const CARD_WIDTH = 368;
const CARD_HEIGHT = 340;
/** Long enough that a pointer passing by opens nothing, and can cross over to the card. */
const DELAY_MS = 180;

interface MergedPeekProps {
  /** Leave out for all chosen repos. */
  repo?: string;
  /** How many there are, which is known before they are loaded. */
  total: number;
  /** The link or button to point at. */
  children: React.ReactNode;
}

/**
 * Shows the latest merged PRs beside its child while that is pointed at or has keyboard
 * focus. An extra only: touch screens get the same from opening the repo.
 */
export function MergedPeek({ repo, total, children }: MergedPeekProps) {
  const ref = useRef<HTMLDivElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const [place, setPlace] = useState<string | null>(null);
  useEffect(() => () => clearTimeout(timer.current), []);

  function show(delay: number) {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      const box = ref.current?.getBoundingClientRect();
      if (!box) return;
      const fitsBelow = box.bottom + CARD_HEIGHT < window.innerHeight || box.top < CARD_HEIGHT;
      const fitsRight = box.left + CARD_WIDTH < window.innerWidth;
      setPlace(`${fitsBelow ? "top-full pt-2" : "bottom-full pb-2"} ${fitsRight ? "left-0" : "right-0"}`);
    }, delay);
  }
  function hide(delay: number) {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setPlace(null), delay);
  }

  return (
    <div
      ref={ref}
      className="relative inline-block"
      onPointerEnter={(event) => event.pointerType === "mouse" && show(DELAY_MS)}
      onPointerLeave={(event) => event.pointerType === "mouse" && hide(DELAY_MS)}
      // Not after a click, whose focus says nothing about wanting to look.
      onFocus={(event) => event.target.matches(":focus-visible") && show(0)}
      onBlur={(event) => !event.currentTarget.contains(event.relatedTarget) && hide(0)}
      onKeyDown={(event) => event.key === "Escape" && hide(0)}
      onClick={() => hide(0)}
    >
      {children}
      {place && (
        // The padding bridges the gap, so the pointer can move onto the card.
        <div className={`absolute z-20 w-92 max-w-[calc(100vw-2rem)] ${place}`}>
          <PeekCard repo={repo} total={total} />
        </div>
      )}
    </div>
  );
}

function PeekCard({ repo, total }: Pick<MergedPeekProps, "repo" | "total">) {
  const query = { ...parsePullRequestQuery(new URLSearchParams("state=merged")), repo };
  const { data, isError } = useQuery({
    queryKey: queryKeys.merged(repo),
    queryFn: ({ signal }) => apiFetch<PullRequestList>(`/api/pulls${toQueryString(query)}`, { signal }),
    enabled: total > 0,
  });
  const rows = Math.min(total, ITEMS);
  const hidden = total - ITEMS;

  let content: React.ReactNode;
  if (total === 0) content = <p className="px-2 text-sm">Nothing merged here lately.</p>;
  else if (isError && !data) content = <p className="px-2 text-sm">The merged pull requests didn&apos;t load.</p>;
  else {
    content = (
      <ul>
        {data
          ? data.items.slice(0, ITEMS).map((item) => (
              <li key={item.id}>
                <a href={item.url} className="flex gap-2.5 rounded-lg px-2 py-1.5 text-fg hover:bg-[rgb(0_0_0/0.08)] hover:no-underline">
                  <span className="flex h-[21px] shrink-0 items-center">
                    <GitMergeIcon aria-label="Merged" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold">{item.title}</span>
                    <span className="block truncate text-xs text-fg-muted">
                      {!repo && `${item.repo.nameWithOwner} `}#{item.number}, <TimeAgo date={item.mergedAt ?? item.updatedAt} />
                    </span>
                  </span>
                </a>
              </li>
            ))
          : Array.from({ length: rows }, (_, index) => (
              <li key={index} aria-hidden className="flex h-[51px] flex-col justify-center gap-2 px-2">
                <SkeletonBox width="85%" height="14px" />
                <SkeletonBox width="40%" height="10px" />
              </li>
            ))}
      </ul>
    );
  }
  return (
    <section
      aria-label={repo ? `Merged in ${repo}` : "Merged lately"}
      className="peek block-merged rounded-block p-3 text-left text-base font-normal tracking-normal whitespace-normal"
    >
      <p className="mb-1 truncate px-2 text-sm text-fg-muted">
        {repo ? `Merged in ${repo}` : "Merged lately"}
      </p>
      {content}
      {hidden > 0 && <p className="mt-1 px-2 text-sm text-fg-muted">and {hidden.toLocaleString("en")} more</p>}
    </section>
  );
}
