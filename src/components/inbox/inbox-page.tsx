import { dehydrate, HydrationBoundary, QueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { Suspense } from "react";
import { PageTitle } from "@/components/ui/page-title";
import { getUserData } from "@/lib/data";
import { queryKeys } from "@/lib/query/keys";
import { InboxSkeleton } from "./inbox-skeleton";
import { InboxView } from "./inbox-view";

/** Server component. `userId` comes from getCurrentUser(). */
export function InboxPage({ userId }: { userId: string }) {
  return (
    <>
      <div className="flex items-baseline justify-between gap-4">
        <PageTitle>Inbox</PageTitle>
        <Link href="/pulls?state=merged" className="text-sm text-fg-muted hover:text-accent">
          Recently merged
        </Link>
      </div>
      <Suspense fallback={<InboxSkeleton />}>
        <PrefetchedInbox userId={userId} />
      </Suspense>
    </>
  );
}

async function PrefetchedInbox({ userId }: { userId: string }) {
  const queryClient = new QueryClient();
  await queryClient.prefetchQuery({
    queryKey: queryKeys.inbox,
    queryFn: () => getUserData(userId).listOpenPullRequests(),
  });
  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <InboxView />
    </HydrationBoundary>
  );
}
