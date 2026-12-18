"use client";

import { Button } from "@primer/react";
import { useEffect, useEffectEvent, useRef } from "react";
import { ItemListSkeleton } from "@/components/ui/item-row";

interface LoadMoreProps {
  isLoading: boolean;
  error: Error | null;
  onLoad: () => void;
}

/** Ends a list that has more: loads the next page shortly before it scrolls into view. */
export function LoadMore({ isLoading, error, onLoad }: LoadMoreProps) {
  const ref = useRef<HTMLDivElement>(null);
  const load = useEffectEvent(onLoad);
  // Scrolling doesn't retry after an error, or it would never stop.
  const isWaiting = !isLoading && !error;

  useEffect(() => {
    const element = ref.current;
    if (!element || !isWaiting) return;
    const observer = new IntersectionObserver(([entry]) => entry?.isIntersecting && load(), { rootMargin: "400px" });
    observer.observe(element);
    return () => observer.disconnect();
  }, [isWaiting]);

  return (
    <div ref={ref} className="border-t border-line-muted">
      {isLoading ? (
        <ItemListSkeleton rows={3} />
      ) : (
        <div className="flex flex-col items-center gap-2 pt-4 text-sm">
          {error && <p role="alert">{error.message}</p>}
          <Button onClick={onLoad}>{error ? "Try again" : "Load more"}</Button>
        </div>
      )}
    </div>
  );
}
