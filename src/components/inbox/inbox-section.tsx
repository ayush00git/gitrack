"use client";

import { Button } from "@primer/react";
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

function InboxSection({
  group,
  count,
  children,
}: {
  group: InboxGroup;
  count?: number;
  children: React.ReactNode;
}) {
  const headingId = useId();
  return (
    <section aria-labelledby={headingId}>
      <h2 id={headingId} className="mb-2 flex min-h-8 items-baseline gap-2 text-lg font-semibold">
        {GROUP_TITLES[group]}
        {count !== undefined && <span className="font-normal text-fg-muted">{count}</span>}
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
