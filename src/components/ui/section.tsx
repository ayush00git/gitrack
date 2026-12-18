import Link from "next/link";
import { useId } from "react";

interface SectionProps {
  title: string;
  count?: number;
  /** A link to the full list, beside the heading. */
  more?: { href: string; label: string };
  children: React.ReactNode;
}

/** A small titled block, for side panels and repository pages. */
export function Section({ title, count, more, children }: SectionProps) {
  const headingId = useId();
  return (
    <section aria-labelledby={headingId}>
      <div className="mb-2 flex min-h-8 items-baseline justify-between gap-3">
        <h2 id={headingId} className="flex items-center gap-2 text-lg font-semibold">
          {title}
          {count !== undefined && <span className="font-normal text-fg-muted">{count.toLocaleString("en")}</span>}
        </h2>
        {more && (
          <Link href={more.href} prefetch={false} className="shrink-0 text-sm">
            {more.label}
          </Link>
        )}
      </div>
      {children}
    </section>
  );
}
