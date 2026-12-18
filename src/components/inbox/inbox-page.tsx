import { dehydrate, HydrationBoundary, QueryClient } from "@tanstack/react-query";
import { Suspense } from "react";
import { PageTitle } from "@/components/ui/page-title";
import { getUserData } from "@/lib/data";
import { loadInbox } from "@/lib/inbox/load";
import { queryKeys } from "@/lib/query/keys";
import { InboxSkeleton } from "./inbox-skeleton";
import { InboxView } from "./inbox-view";

/** Server component. `userId` comes from getCurrentUser(). */
export function InboxPage({ userId }: { userId: string }) {
  return (
    <>
      <PageTitle>Inbox</PageTitle>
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
    queryFn: () => loadInbox(getUserData(userId)),
  });
  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <InboxView />
    </HydrationBoundary>
  );
}
