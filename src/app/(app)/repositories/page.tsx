import type { Metadata } from "next";
import { PageTitle } from "@/components/ui/page-title";

export const metadata: Metadata = { title: "Repositories" };

export default function Page() {
  return <PageTitle>Repositories</PageTitle>;
}
