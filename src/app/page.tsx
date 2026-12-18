import { Landing } from "@/components/landing/landing";
import { AppShell } from "@/components/shell/app-shell";
import { InboxPage } from "@/components/inbox/inbox-page";
import { getCurrentUser } from "@/lib/auth/current-user";

/** Landing page when signed out, inbox when signed in. */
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
  return (
    <AppShell user={user}>
      <InboxPage userId={user.id} />
    </AppShell>
  );
}
