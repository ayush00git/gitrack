import type { Metadata } from "next";
import { PageTitle } from "@/components/ui/page-title";

export const metadata: Metadata = { title: "Account" };

export default function Page() {
  return <PageTitle>Account</PageTitle>;
}
