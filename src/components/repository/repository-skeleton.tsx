import { SkeletonBox } from "@primer/react";
import { ItemListSkeleton } from "@/components/ui/item-row";
import { PageTitle } from "@/components/ui/page-title";
import { Section } from "@/components/ui/section";
import { RepositoryBreadcrumb } from "./repository-breadcrumb";

export function RepositorySkeleton({ name, isWindow = false }: { name: string; isWindow?: boolean }) {
  return (
    <>
      {!isWindow && <RepositoryBreadcrumb />}
      <PageTitle>{name}</PageTitle>
      <div aria-hidden className="-mt-3 mb-6 flex h-[21px] items-center">
        <SkeletonBox width="220px" height="14px" />
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-2 lg:gap-12">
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
