"use client";

import { useParams } from "next/navigation";
import { RepositorySkeleton } from "@/components/repository/repository-skeleton";

export default function Loading() {
  const { owner, name } = useParams<{ owner: string; name: string }>();
  return <RepositorySkeleton name={`${owner}/${name}`} />;
}
