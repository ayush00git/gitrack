import { redirect } from "next/navigation";
import { AppShell } from "@/components/shell/app-shell";
import { getCurrentUser } from "@/lib/auth/current-user";

/** Pages must still call getCurrentUser() themselves: layouts don't re-run on every navigation. */
export default async function SignedInLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser();
  if (!user) redirect("/");
  return <AppShell user={user}>{children}</AppShell>;
}
