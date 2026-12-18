import { ItemListSkeleton } from "@/components/ui/item-row";
import { InboxSection, InboxSections } from "./inbox-section";

export function InboxSkeleton() {
  return (
    <InboxSections>
      <InboxSection group="needs_you">
        <ItemListSkeleton rows={3} />
      </InboxSection>
      {/* Hidden so that "Loading" is announced once. */}
      <div aria-hidden>
        <InboxSection group="waiting">
          <ItemListSkeleton rows={3} />
        </InboxSection>
      </div>
    </InboxSections>
  );
}
