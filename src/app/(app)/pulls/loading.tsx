import { ListPageSkeleton } from "@/components/lists/list-page-skeleton";

export default function Loading() {
  return <ListPageSkeleton title="Pull requests" tabs={3} hasRepoFilter />;
}
