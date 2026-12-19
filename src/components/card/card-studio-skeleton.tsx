import { SkeletonBox } from "@primer/react";
import { PageTitle } from "@/components/ui/page-title";

export function CardStudioSkeleton() {
  return (
    <div role="status">
      <span className="sr-only">Loading</span>
      <PageTitle>Your work, as a city</PageTitle>
      {/* The space of the introduction. */}
      <div className="h-[72px]" />
      <div aria-hidden className="grid grid-cols-[minmax(0,1fr)] gap-10 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="aspect-[4/3] rounded-block bg-block" />
        <div className="flex flex-col gap-8">
          {Array.from({ length: 3 }, (_, index) => (
            <div key={index} className="flex flex-col gap-3">
              <SkeletonBox width="60%" height="24px" />
              <SkeletonBox width="90%" height="14px" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
