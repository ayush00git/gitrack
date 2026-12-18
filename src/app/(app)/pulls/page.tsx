import type { Metadata } from "next";
import { PageTitle } from "@/components/ui/page-title";

export const metadata: Metadata = { title: "Pull requests" };

export default function Page() {
  return <PageTitle>Pull requests</PageTitle>;
}
