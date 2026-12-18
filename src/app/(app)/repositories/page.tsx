import { dehydrate, HydrationBoundary, QueryClient } from "@tanstack/react-query";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { RepositoryList } from "@/components/lists/repository-list";
import { getCurrentUser } from "@/lib/auth/current-user";
import { getUserData } from "@/lib/data";
import { type PageSearchParams, parseRepoQuery, toUrlSearchParams } from "@/lib/filters/url-state";
import { queryKeys } from "@/lib/query/keys";

export const metadata: Metadata = { title: "Repositories" };

export default async function Page({ searchParams }: { searchParams: Promise<PageSearchParams> }) {
  const user = await getCurrentUser();
  if (!user) redirect("/");

  const query = parseRepoQuery(toUrlSearchParams(await searchParams));
  const queryClient = new QueryClient();
  await queryClient.prefetchQuery({
    queryKey: queryKeys.repositories(query),
    queryFn: () => getUserData(user.id).listRepositories(query),
  });

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <RepositoryList query={query} />
    </HydrationBoundary>
  );
}
