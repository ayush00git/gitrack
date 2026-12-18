import { RepoGridSkeleton } from "@/components/repos/repo-grid";
import { PageTitle } from "@/components/ui/page-title";

export default function Loading() {
  return (
    <>
      <PageTitle>What do you want to keep an eye on?</PageTitle>
      {/* The space of the introduction and the filters. */}
      <div className="h-[190px]" />
      <RepoGridSkeleton />
    </>
  );
}
