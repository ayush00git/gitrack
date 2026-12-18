import { RepoGridSkeleton } from "@/components/repos/repo-grid";
import { PageTitle } from "@/components/ui/page-title";

export default function Loading() {
  return (
    <>
      <PageTitle>Which repositories do you want to see?</PageTitle>
      {/* The space of the introduction and the filters. */}
      <div className="h-[125px]" />
      <RepoGridSkeleton />
    </>
  );
}
