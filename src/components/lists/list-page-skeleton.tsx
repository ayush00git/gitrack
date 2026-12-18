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
      </div>
      {tabs > 0 ? (
        <>
          <div aria-hidden className="mb-4 flex h-[41px] items-center gap-6">
            {Array.from({ length: tabs }, (_, index) => (
              <SkeletonBox key={index} width="96px" height="20px" />
            ))}
          </div>
          <ItemListSkeleton rows={10} />
        </>
      ) : (
        <ItemListSkeleton rows={10} />
      )}
    </>
  );
}
