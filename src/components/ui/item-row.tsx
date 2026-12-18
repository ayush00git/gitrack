import { SkeletonBox } from "@primer/react";

interface ItemRowProps {
  icon: React.ReactNode;
  /** Left out where every row is from the same repo. */
  repo?: string;
  number: number;
  title: string;
  /** The row's main link. It covers the whole row. */
  href: string;
  /** Second line. Links here need `relative z-1` to sit above the row link. */
  meta: React.ReactNode;
  /** Columns on the right of wide screens. Repeat anything essential in `meta` for narrow ones, with `lg:hidden`. */
  trailing?: React.ReactNode;
}

/** One PR or issue, laid out like a GitHub list row. Render inside <ItemList>. */
export function ItemRow({ icon, repo, number, title, href, meta, trailing }: ItemRowProps) {
  return (
    <li className="fade relative flex gap-3 rounded-lg px-3 py-3 hover:bg-hover">
      <span className="flex h-6 shrink-0 items-center">{icon}</span>
      <div className="min-w-0 flex-1">
        <a
          href={href}
          className="text-base font-semibold text-fg [overflow-wrap:anywhere] before:absolute before:inset-0 before:rounded-lg hover:text-accent"
        >
          {title}
        </a>
        <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-fg-muted">
          <span className="[overflow-wrap:anywhere]">
            {repo && <>{repo}&nbsp;</>}#{number}
          </span>
          {meta}
        </div>
      </div>
      {trailing && <div className="hidden shrink-0 items-start gap-4 pt-px text-sm text-fg-muted lg:flex">{trailing}</div>}
    </li>
  );
}

export function ItemList({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <ul aria-label={label} className="-mx-3">
      {children}
    </ul>
  );
}

/** Same paddings and line heights as ItemRow, so real rows don't shift the page. */
export function ItemListSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <div role="status">
      <span className="sr-only">Loading</span>
      <div aria-hidden className="-mx-3">
        {Array.from({ length: rows }, (_, index) => (
          <div key={index} className="flex gap-3 px-3 py-3">
            <span className="flex h-6 shrink-0 items-center">
              <SkeletonBox width="16px" height="16px" />
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex h-6 items-center">
                <SkeletonBox width={`${[62, 48, 70, 55][index % 4]}%`} height="14px" />
              </div>
              <div className="mt-0.5 flex h-[21px] items-center">
                <SkeletonBox width={`${[38, 44, 30, 36][index % 4]}%`} height="12px" />
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
