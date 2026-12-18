import { dehydrate, HydrationBoundary, QueryClient } from "@tanstack/react-query";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { IssueList } from "@/components/lists/issue-list";
import { getCurrentUser } from "@/lib/auth/current-user";
import { getUserData } from "@/lib/data";
import { getNextPage } from "@/lib/filters/pages";
import { type PageSearchParams, parseIssueQuery, toUrlSearchParams } from "@/lib/filters/url-state";
import { queryKeys } from "@/lib/query/keys";

export const metadata: Metadata = { title: "Issues" };

export default async function Page({ searchParams }: { searchParams: Promise<PageSearchParams> }) {
  const user = await getCurrentUser();
  if (!user) redirect("/");

  // The list starts at the top, and loads more as it scrolls.
  const query = { ...parseIssueQuery(toUrlSearchParams(await searchParams)), page: 1 };
  const queryClient = new QueryClient();
  await queryClient.prefetchInfiniteQuery({
    queryKey: queryKeys.issues(query),
    initialPageParam: 1,
    getNextPageParam: getNextPage,
    queryFn: () => getUserData(user.id).listIssues(query),
  });

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <IssueList query={query} />
    </HydrationBoundary>
  );
}
