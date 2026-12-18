import { SkeletonBox } from "@primer/react";
import { ItemListSkeleton } from "@/components/ui/item-row";
import { WallGrid } from "./wall-grid";

export function InboxSkeleton() {
  return (
    <>
      <div aria-hidden className="mb-6 grid grid-cols-2 gap-y-1 md:flex md:gap-12">
        {Array.from({ length: 4 }, (_, index) => (
          <div key={index} className="flex h-[85px] flex-col justify-center gap-2">
            <SkeletonBox width="40px" height="32px" />
            <SkeletonBox width="96px" height="14px" />
          </div>
        ))}
      </div>
      <WallGrid>
        {Array.from({ length: 6 }, (_, index) => (
          // Hidden after the first, so that "Loading" is announced once.
          <div key={index} aria-hidden={index > 0} className="rounded-lg border border-line p-4">
            <div aria-hidden className="mb-4 flex items-center gap-3">
              <SkeletonBox width="40px" height="40px" />
              <SkeletonBox width="50%" height="16px" />
            </div>
            <ItemListSkeleton rows={3} />
          </div>
        ))}
      </WallGrid>
    </>
  );
}
