"use client";

import { Button, CounterLabel } from "@primer/react";
import { useId, useState } from "react";
import { ItemList } from "@/components/ui/item-row";
import type { InboxGroup } from "@/lib/inbox/classify";
import type { InboxItem } from "@/lib/inbox/group";
import { InboxRow } from "./inbox-row";

const GROUP_TITLES: Record<InboxGroup, string> = {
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
  count?: number;
  children: React.ReactNode;
}) {
  const headingId = useId();
  const type = group === "needs_you" ? "text-base text-fg" : "text-sm text-fg-muted";
  return (
    <section aria-labelledby={headingId}>
      <h2 id={headingId} className={`mb-1 flex min-h-6 items-center gap-2 font-semibold ${type}`}>
        {GROUP_TITLES[group]}
        {count !== undefined && <CounterLabel>{count}</CounterLabel>}
      </h2>
      {children}
    </section>
  );
}

const ITEMS_AT_ONCE = 10;

/** Starts with the latest few, and says how many more there are. */
export function GroupSection({
  group,
  items,
  emptyText,
  showRepo,
}: {
  group: InboxGroup;
  items: InboxItem[];
  emptyText?: string;
  showRepo?: boolean;
}) {
  const [shown, setShown] = useState(ITEMS_AT_ONCE);
  const hidden = items.length - shown;
  return (
    <InboxSection group={group} count={items.length}>
      {items.length > 0 ? (
        <ItemList label={GROUP_TITLES[group]}>
          {items.slice(0, shown).map((item) => (
            <InboxRow key={item.pullRequest.id} item={item} showRepo={showRepo} />
          ))}
        </ItemList>
      ) : (
        <p className="text-sm text-fg-muted">{emptyText}</p>
      )}
      {hidden > 0 && (
        <div className="mt-2">
          <Button size="small" onClick={() => setShown(shown + ITEMS_AT_ONCE)}>
            Show {Math.min(hidden, ITEMS_AT_ONCE)} more
          </Button>
        </div>
      )}
    </InboxSection>
  );
}

/** Groups on the left, the side panel on the right; one column on narrow screens. */
export function InboxLayout({ aside, children }: { aside: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-[minmax(0,1fr)_19rem] lg:gap-10">
      <div className="flex flex-col gap-8">{children}</div>
      <div className="flex flex-col gap-8">{aside}</div>
    </div>
  );
}
