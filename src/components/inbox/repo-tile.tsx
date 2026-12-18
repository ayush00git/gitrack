import { Avatar } from "@primer/react";
import Link from "next/link";
import { repoPath } from "@/lib/filters/repo-path";
import { stagger } from "@/lib/stagger";
import type { InboxItem } from "@/lib/inbox/group";
import type { WallCard } from "@/lib/inbox/repo-wall";
import type { RepositorySummary } from "@/types/domain";
import { ReasonIcon } from "./inbox-row";
import { MergedPeek } from "./merged-peek";

const ITEMS_PER_TILE = 3;

interface TileLinkProps {
  name: string;
  onOpen: (name: string) => void;
  /** Off where pointing at the card shows something better. */
  hasTooltip?: boolean;
  className: string;
  children: React.ReactNode;
}

/** Covers its whole card. A plain click opens the window; a new tab gets the repo's own page. */
function TileLink({ name, onOpen, hasTooltip = true, className, children }: TileLinkProps) {
  return (
    <Link
      href={repoPath(name)}
      prefetch={false}
      aria-label={name}
      title={hasTooltip ? name : undefined}
      onNavigate={(event) => {
        event.preventDefault();
        onOpen(name);
      }}
      className={`text-fg before:absolute before:inset-0 before:rounded-block hover:no-underline ${className}`}
    >
      {children}
    </Link>
  );
}

/** One repo with its open PRs, as a block in the colour of its most urgent one. */
export function RepoTile({
  card: { summary, items },
  index,
  onOpen,
}: {
  card: WallCard;
  index: number;
  onOpen: (name: string) => void;
}) {
  const { repo } = summary;
  const [owner, name] = repo.nameWithOwner.split("/");
  const hidden = items.length - ITEMS_PER_TILE;
  return (
    <section
      aria-label={repo.nameWithOwner}
      style={stagger(index + 2)}
      className={`rise relative flex min-h-56 flex-col gap-6 rounded-block p-5 transition-[translate] duration-150 hover:-translate-y-0.5 md:p-6 ${blockOf(items)}`}
    >
      <div className="flex items-start gap-3">
        <h2 className="min-w-0 flex-1">
          <span className="block truncate text-sm text-fg-muted">{owner}</span>
          <TileLink
            name={repo.nameWithOwner}
            onOpen={onOpen}
            className="line-clamp-2 text-[1.75rem] leading-[1.1] font-semibold tracking-tight [overflow-wrap:anywhere]"
          >
            {name}
          </TileLink>
        </h2>
        <Avatar src={summary.ownerAvatarUrl} size={40} square alt="" />
      </div>
      <ul aria-label="Open pull requests" className="mt-auto flex flex-col gap-3">
        {items.slice(0, ITEMS_PER_TILE).map((item) => (
          <TileItem key={item.pullRequest.id} item={item} />
        ))}
        {hidden > 0 && <li className="text-sm text-fg-muted">and {hidden} more</li>}
      </ul>
    </section>
  );
}

/** The colour of the most urgent state among these PRs. */
export function blockOf(items: InboxItem[]): string {
  if (items.some(({ group }) => group === "needs_you")) return "block-needs";
  if (items.some(({ group }) => group === "waiting")) return "block-waiting";
  return "bg-block";
}

function TileItem({ item: { pullRequest, reason } }: { item: InboxItem }) {
  return (
    <li className="flex gap-2.5">
      <span className="flex h-6 shrink-0 items-center">
        <ReasonIcon code={reason.code} size={16} />
      </span>
      <span className="min-w-0">
        <span className="block truncate text-base font-semibold" title={pullRequest.title}>
          {pullRequest.title}
        </span>
        <span className="block truncate text-sm text-fg-muted" title={reason.text}>
          {reason.text}
        </span>
      </span>
    </li>
  );
}

/** A repo without open PRs: just its name, because there is nothing to do. */
export function QuietTile({ summary, index, onOpen }: { summary: RepositorySummary; index: number; onOpen: (name: string) => void }) {
  const { repo } = summary;
  return (
    <MergedPeek repo={repo.nameWithOwner} total={summary.pullRequests.merged}>
      <div style={stagger(index)} className="fade relative flex items-center gap-2.5 rounded-full bg-block py-2 pr-4 pl-2 hover:bg-hover">
        <Avatar src={summary.ownerAvatarUrl} size={24} alt="" />
        <TileLink name={repo.nameWithOwner} onOpen={onOpen} hasTooltip={false} className="max-w-64 truncate text-base">
          {repo.nameWithOwner.split("/")[1]}
        </TileLink>
      </div>
    </MergedPeek>
  );
}
