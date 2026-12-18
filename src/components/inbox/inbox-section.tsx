import { useId } from "react";
import type { InboxGroup } from "@/lib/inbox/classify";

export const GROUP_TITLES: Record<InboxGroup, string> = {
  needs_you: "Needs you",
  waiting: "Waiting on others",
  draft: "Drafts",
};

/** "Needs you" has a larger, darker heading; the other groups stay quiet. */
export function InboxSection({
  group,
  count,
  children,
}: {
  group: InboxGroup;
  count?: React.ReactNode;
  children: React.ReactNode;
}) {
  const headingId = useId();
  const type = group === "needs_you" ? "text-base text-fg" : "text-sm text-fg-muted";
  return (
    <section aria-labelledby={headingId}>
      <h2 id={headingId} className={`mb-1 flex min-h-6 items-center gap-2 font-semibold ${type}`}>
        {GROUP_TITLES[group]}
        {count}
      </h2>
      {children}
    </section>
  );
}

export function InboxSections({ children }: { children: React.ReactNode }) {
  return <div className="flex flex-col gap-10">{children}</div>;
}
