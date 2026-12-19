"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const ITEMS = [
  { href: "/", label: "Inbox" },
  { href: "/pulls", label: "Pulls", fullLabel: "Pull requests" },
  { href: "/issues", label: "Issues" },
  { href: "/repositories", label: "Repos", fullLabel: "Repositories" },
  { href: "/card", label: "Card", fullLabel: "Profile card" },
];

/** A page below a section, such as one repository, still marks the section. */
function isCurrent(href: string, pathname: string) {
  if (pathname === href) return "page";
  return href !== "/" && pathname.startsWith(`${href}/`) ? "true" : undefined;
}

export function MainNav() {
  const pathname = usePathname();
  return (
    <nav aria-label="Main">
      <ul className="-mx-2.5 flex sm:-mx-3 md:mx-0">
        {ITEMS.map(({ href, label, fullLabel }) => (
          <li key={href}>
            <Link
              href={href}
              aria-label={fullLabel}
              aria-current={isCurrent(href, pathname)}
              className="flex h-9 items-center rounded-full px-2.5 text-base sm:px-3 text-fg-muted hover:text-fg hover:no-underline aria-[current]:font-semibold aria-[current]:text-fg"
            >
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
