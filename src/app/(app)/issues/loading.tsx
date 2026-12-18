import { ListPageSkeleton } from "@/components/lists/list-page-skeleton";

export default function Loading() {
  return <ListPageSkeleton title="Issues" tabs={2} hasRepoFilter />;
}
