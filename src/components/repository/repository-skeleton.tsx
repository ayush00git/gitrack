import { SkeletonBox } from "@primer/react";
import { ItemListSkeleton } from "@/components/ui/item-row";
import { Section } from "@/components/ui/section";
import { RepositoryBreadcrumb } from "./repository-breadcrumb";

export function RepositorySkeleton({ name, isWindow = false }: { name: string; isWindow?: boolean }) {
  return (
    <>
      {!isWindow && <RepositoryBreadcrumb />}
      <div className="mb-12 rounded-block bg-block p-6 md:p-10">
        <h1 className="font-semibold tracking-tight [overflow-wrap:anywhere]">
          <span className="block text-lg font-normal tracking-normal text-fg-muted">{name.split("/")[0]}</span>
          <span className="text-hero">{name.split("/")[1]}</span>
        </h1>
        <div aria-hidden className="mt-2 flex h-6 items-center">
          <SkeletonBox width="220px" height="14px" />
        </div>
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-10 lg:grid-cols-2 lg:gap-16">
        <Section title="Open pull requests">
          <ItemListSkeleton rows={6} />
        </Section>
        {/* Hidden so that "Loading" is announced once. */}
        <div aria-hidden>
          <Section title="Open issues">
            <ItemListSkeleton rows={6} />
          </Section>
        </div>
      </div>
    </>
  );
}
