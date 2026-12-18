import { dehydrate, HydrationBoundary, QueryClient } from "@tanstack/react-query";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { RepoPicker } from "@/components/repos/repo-picker";
import { getCurrentUser } from "@/lib/auth/current-user";
import { getUserData } from "@/lib/data";
import { queryKeys } from "@/lib/query/keys";

export const metadata: Metadata = { title: "Choose repositories" };

export default async function Page() {
  const user = await getCurrentUser();
  if (!user) redirect("/");

  const queryClient = new QueryClient();
  await queryClient.prefetchQuery({
    queryKey: queryKeys.contributedRepos,
    queryFn: () => getUserData(user.id).listContributedRepos(),
  });

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <RepoPicker login={user.login} />
    </HydrationBoundary>
  );
}
