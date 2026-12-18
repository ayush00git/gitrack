import { SkeletonBox } from "@primer/react";
import { ItemListSkeleton } from "@/components/ui/item-row";
import { PageTitle } from "@/components/ui/page-title";

/** Stands in for a list page during navigation, with the same heights as the real one. */
export function ListPageSkeleton({ title, tabs = 0, hasRepoFilter = false }: {
  title: string;
  tabs?: number;
  hasRepoFilter?: boolean;
}) {
  return (
    <>
      <PageTitle>{title}</PageTitle>
      <div aria-hidden>
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <div className="w-full md:w-auto md:flex-1">
            <SkeletonBox height="32px" />
          </div>
          {hasRepoFilter && <SkeletonBox width="164px" height="32px" />}
          <SkeletonBox width="156px" height="32px" />
        </div>
        {tabs > 0 && (
          <div className="mb-1 flex h-[41px] gap-4 border-b border-line-muted pt-2">
            {Array.from({ length: tabs }, (_, index) => (
              <SkeletonBox key={index} width="72px" height="16px" />
            ))}
          </div>
        )}
      </div>
      <ItemListSkeleton />
    </>
  );
}
