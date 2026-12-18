import { SkeletonBox } from "@primer/react";

export function RepoGrid({ children }: { children: React.ReactNode }) {
  return (
    <ul aria-label="Repositories" className="grid grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
      {children}
    </ul>
  );
}

/** Cards as tall as RepoCard, so the real ones don't shift the page. */
export function RepoGridSkeleton({ cards = 12 }: { cards?: number }) {
  return (
    <div role="status">
      <span className="sr-only">Loading</span>
      <div aria-hidden className="grid grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
        {Array.from({ length: cards }, (_, index) => (
          <div key={index} className="flex h-[154px] flex-col justify-between rounded-lg border border-line p-4">
            <div className="flex gap-3">
              <SkeletonBox width="32px" height="32px" />
              <div className="flex-1 space-y-2">
                <SkeletonBox width="40%" height="12px" />
                <SkeletonBox width="75%" height="16px" />
              </div>
            </div>
            <SkeletonBox width="80%" height="12px" />
            <SkeletonBox width="45%" height="12px" />
          </div>
        ))}
      </div>
    </div>
  );
}
