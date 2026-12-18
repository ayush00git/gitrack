import { PageTitle } from "@/components/ui/page-title";

/** Server component. `userId` comes from getCurrentUser(). */
export async function InboxPage({ userId }: { userId: string }) {
  void userId;
  return <PageTitle>Inbox</PageTitle>;
}
