import { Landing } from "@/components/landing/landing";
import { AppShell } from "@/components/shell/app-shell";
import { InboxPage } from "@/components/inbox/inbox-page";
import { getCurrentUser } from "@/lib/auth/current-user";

/** Landing page when signed out, inbox when signed in. */
export default async function HomePage() {
  const user = await getCurrentUser();
  if (!user) return <Landing />;
  return (
    <AppShell user={user}>
      <InboxPage userId={user.id} />
    </AppShell>
  );
}
