"use client";

import { RepoIcon } from "@primer/octicons-react";
import { LinkButton } from "@primer/react";
import Link from "next/link";
import { EmptyState } from "@/components/ui/page-states";

export function NoReposChosen() {
  return (
    <EmptyState
      icon={RepoIcon}
      title="Choose your repositories first"
      action={
        <LinkButton as={Link} href="/repositories" variant="primary">
          Choose repositories
        </LinkButton>
      }
    >
      gitrack loads pull requests and issues only from the repositories you pick.
    </EmptyState>
  );
}
