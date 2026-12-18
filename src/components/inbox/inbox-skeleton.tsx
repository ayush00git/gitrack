import { SkeletonBox } from "@primer/react";
import { ItemListSkeleton } from "@/components/ui/item-row";
import { Section } from "@/components/ui/section";
import { InboxLayout, InboxSection } from "./inbox-section";

export function InboxSkeleton() {
  return (
    <InboxLayout
      aside={
        <div aria-hidden className="flex flex-col gap-8">
          <Section title="Recently merged">
            <LinesSkeleton rows={6} height="h-[49px]" />
          </Section>
          <Section title="Active repositories">
            <LinesSkeleton rows={8} height="h-8" />
          </Section>
        </div>
      }
    >
      <InboxSection group="needs_you">
        <ItemListSkeleton rows={5} />
      </InboxSection>
      {/* Hidden so that "Loading" is announced once. */}
      <div aria-hidden>
        <InboxSection group="waiting">
          <ItemListSkeleton rows={6} />
        </InboxSection>
      </div>
    </InboxLayout>
  );
}

function LinesSkeleton({ rows, height }: { rows: number; height: string }) {
  return Array.from({ length: rows }, (_, index) => (
    <div key={index} className={`flex items-center ${height}`}>
      <SkeletonBox width={`${[85, 70, 90, 60][index % 4]}%`} height="14px" />
    </div>
  ));
}
