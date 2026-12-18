import { SkeletonBox } from "@primer/react";
import { WallGrid } from "./wall-grid";

export function InboxSkeleton() {
  return (
    <div role="status">
      <span className="sr-only">Loading</span>
      <div aria-hidden>
        <div className="mb-10 flex max-w-[46rem] flex-col gap-3 md:mb-14">
          <SkeletonBox width="100%" height="clamp(2rem, 1.2rem + 3.4vw, 3.6rem)" />
          <SkeletonBox width="55%" height="clamp(2rem, 1.2rem + 3.4vw, 3.6rem)" />
        </div>
        <WallGrid>
          {Array.from({ length: 6 }, (_, index) => (
            <div key={index} className="h-72 rounded-block bg-block" />
          ))}
        </WallGrid>
      </div>
    </div>
  );
}
