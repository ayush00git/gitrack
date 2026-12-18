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

/** A page below a section, such as one repository, still marks the section. */
function isCurrent(href: string, pathname: string) {
  if (pathname === href) return "page";
  return href !== "/" && pathname.startsWith(`${href}/`) ? "true" : undefined;
}

export function MainNav() {
  const pathname = usePathname();
  // The header draws the line below, so the shadow would double it.
  return (
    <UnderlineNav aria-label="Main" variant="flush" hideIconsBreakpoint={null} className="[box-shadow:none]!">
      {ITEMS.map(({ href, label, icon }) => (
        <UnderlineNav.Item
          key={href}
          as={Link}
          href={href}
          leadingVisual={icon}
          aria-current={isCurrent(href, pathname)}
        >
          {label}
        </UnderlineNav.Item>
      ))}
    </UnderlineNav>
  );
}
