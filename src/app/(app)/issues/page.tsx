import type { Metadata } from "next";
import { PageTitle } from "@/components/ui/page-title";

export const metadata: Metadata = { title: "Issues" };

export default function Page() {
  return <PageTitle>Issues</PageTitle>;
}
