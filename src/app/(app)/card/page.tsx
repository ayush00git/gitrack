import { dehydrate, HydrationBoundary, QueryClient } from "@tanstack/react-query";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { CardStudio } from "@/components/card/card-studio";
import { getDb } from "@/db/client";
import { getCurrentUser } from "@/lib/auth/current-user";
import { loadCardSettings } from "@/lib/card/store";
import { queryKeys } from "@/lib/query/keys";

export const metadata: Metadata = { title: "Profile card" };

export default async function Page() {
  const user = await getCurrentUser();
  if (!user) redirect("/");

  const queryClient = new QueryClient();
  await queryClient.prefetchQuery({ queryKey: queryKeys.card, queryFn: () => loadCardSettings(getDb(), user) });
  const origin = process.env.AUTH_URL ? new URL(process.env.AUTH_URL).origin : `https://${(await headers()).get("host")}`;

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <CardStudio login={user.login} origin={origin} />
    </HydrationBoundary>
  );
}
