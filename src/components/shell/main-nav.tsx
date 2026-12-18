"use client";

import { GitPullRequestIcon, InboxIcon, IssueOpenedIcon, RepoIcon } from "@primer/octicons-react";
import { UnderlineNav } from "@primer/react";
import Link from "next/link";
import { usePathname } from "next/navigation";

const ITEMS = [
  { href: "/", label: "Inbox", icon: <InboxIcon /> },
  { href: "/pulls", label: "Pull requests", icon: <GitPullRequestIcon /> },
  { href: "/issues", label: "Issues", icon: <IssueOpenedIcon /> },
  { href: "/repositories", label: "Repositories", icon: <RepoIcon /> },
];

export function MainNav() {
  const pathname = usePathname();
  return (
    <UnderlineNav aria-label="Main" variant="flush">
      {ITEMS.map(({ href, label, icon }) => (
        <UnderlineNav.Item
          key={href}
          as={Link}
          href={href}
          leadingVisual={icon}
          aria-current={pathname === href ? "page" : undefined}
        >
          {label}
        </UnderlineNav.Item>
      ))}
    </UnderlineNav>
  );
}
