import { redirect } from "next/navigation";
import { Landing } from "@/components/landing/landing";
import { AppShell } from "@/components/shell/app-shell";
import { InboxPage } from "@/components/inbox/inbox-page";
import { getUserData } from "@/lib/data";
import { getCurrentUser } from "@/lib/auth/current-user";

/** Landing page when signed out, inbox when signed in, and the repo picker before anything is chosen. */
export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string | string[] }>;
}) {
  const user = await getCurrentUser();
  if (!user) {
    const { error } = await searchParams;
    return <Landing errorCode={Array.isArray(error) ? error[0] : error} />;
  }
  const { selectedRepos } = await getUserData(user.id).getSyncStatus();
  if (selectedRepos === 0) redirect("/repositories");
  return (
    <AppShell user={user}>
      <InboxPage userId={user.id} />
    </AppShell>
  );
}
