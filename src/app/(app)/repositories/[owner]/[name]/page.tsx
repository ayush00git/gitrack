import { dehydrate, HydrationBoundary, QueryClient } from "@tanstack/react-query";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { RepositoryView } from "@/components/repository/repository-view";
import { getCurrentUser } from "@/lib/auth/current-user";
import { getUserData } from "@/lib/data";
import { queryKeys } from "@/lib/query/keys";

type Props = PageProps<"/repositories/[owner]/[name]">;

async function readName({ params }: Props): Promise<string> {
  const { owner, name } = await params;
  return `${owner}/${name}`;
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  return { title: await readName(props) };
}

export default async function Page(props: Props) {
  const user = await getCurrentUser();
  if (!user) redirect("/");

  const name = await readName(props);
  const queryClient = new QueryClient();
  await queryClient.prefetchQuery({
    queryKey: queryKeys.repository(name),
    queryFn: () => getUserData(user.id).getRepository(name),
  });

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <RepositoryView name={name} />
    </HydrationBoundary>
  );
}
