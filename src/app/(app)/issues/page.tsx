import { dehydrate, HydrationBoundary, QueryClient } from "@tanstack/react-query";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { IssueList } from "@/components/lists/issue-list";
import { getCurrentUser } from "@/lib/auth/current-user";
import { getUserData } from "@/lib/data";
import { type PageSearchParams, parseIssueQuery, toUrlSearchParams } from "@/lib/filters/url-state";
import { queryKeys } from "@/lib/query/keys";

export const metadata: Metadata = { title: "Issues" };

export default async function Page({ searchParams }: { searchParams: Promise<PageSearchParams> }) {
  const user = await getCurrentUser();
  if (!user) redirect("/");

  const query = parseIssueQuery(toUrlSearchParams(await searchParams));
  const queryClient = new QueryClient();
  await queryClient.prefetchQuery({
    queryKey: queryKeys.issues(query),
    queryFn: () => getUserData(user.id).listIssues(query),
  });

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <IssueList query={query} />
    </HydrationBoundary>
  );
}
