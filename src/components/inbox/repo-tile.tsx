import { GitMergeIcon, IssueOpenedIcon } from "@primer/octicons-react";
import { Avatar, Label } from "@primer/react";
import Link from "next/link";
import { TimeAgo } from "@/components/ui/time-ago";
import { repoPath } from "@/lib/filters/repo-path";
import type { InboxItem } from "@/lib/inbox/group";
import type { WallCard } from "@/lib/inbox/repo-wall";
import type { RepositorySummary } from "@/types/domain";
import { ReasonIcon } from "./inbox-row";

const ITEMS_PER_TILE = 4;

interface TileLinkProps {
  name: string;
  onOpen: (name: string) => void;
  className: string;
  children: React.ReactNode;
}

/** Covers its whole card. A plain click opens the window; a new tab gets the repo's own page. */
function TileLink({ name, onOpen, className, children }: TileLinkProps) {
  return (
    <Link
      href={repoPath(name)}
      prefetch={false}
      title={name}
      onNavigate={(event) => {
        event.preventDefault();
        onOpen(name);
      }}
      className={`text-fg before:absolute before:inset-0 before:rounded-lg hover:no-underline ${className}`}
    >
      {children}
    </Link>
  );
}

/** One repo with its open PRs. Looks like the card it was picked from. */
export function RepoTile({ card: { summary, items }, onOpen }: { card: WallCard; onOpen: (name: string) => void }) {
  const { repo } = summary;
  const [owner, name] = repo.nameWithOwner.split("/");
  const needsYou = items.filter(({ group }) => group === "needs_you").length;
  const hidden = items.length - ITEMS_PER_TILE;
  return (
    <section
      aria-label={repo.nameWithOwner}
      className={`relative flex h-full flex-col rounded-lg border hover:bg-hover ${needsYou > 0 ? "border-line-accent" : "border-line"}`}
    >
      <div className="flex items-center gap-3 p-4">
        <Avatar src={summary.ownerAvatarUrl} size={40} square alt="" />
        <h2 className="min-w-0 flex-1">
          <span className="block truncate text-xs text-fg-muted">{owner}</span>
          <TileLink name={repo.nameWithOwner} onOpen={onOpen} className="block truncate text-base font-semibold">
            {name}
          </TileLink>
        </h2>
        {needsYou > 0 && (
          <Label variant="accent" size="large">
            {needsYou} {needsYou === 1 ? "needs" : "need"} you
          </Label>
        )}
      </div>
      <ul aria-label="Open pull requests" className="flex flex-1 flex-col gap-3 px-4">
        {items.slice(0, ITEMS_PER_TILE).map((item) => (
          <TileItem key={item.pullRequest.id} item={item} />
        ))}
        {hidden > 0 && <li className="text-sm text-fg-muted">{hidden} more</li>}
      </ul>
      <p className="mt-4 flex flex-wrap gap-x-4 gap-y-1 border-t border-line-muted px-4 py-3 text-xs text-fg-muted">
        <RepoCounts summary={summary} />
        <TimeAgo date={summary.lastActivityAt} className="ml-auto" />
      </p>
    </section>
  );
}

function TileItem({ item: { pullRequest, group, reason } }: { item: InboxItem }) {
  return (
    <li className="flex gap-3">
      <span className="flex h-[21px] shrink-0 items-center">
        <ReasonIcon code={reason.code} size={16} />
      </span>
      <span className="min-w-0">
        <span className={`line-clamp-2 text-sm [overflow-wrap:anywhere] ${group === "needs_you" ? "font-semibold" : ""}`}>
          {pullRequest.title}
        </span>
        <span className="block text-xs text-fg-muted [overflow-wrap:anywhere]">{reason.text}</span>
      </span>
    </li>
  );
}

/** A repo without open PRs: small, because there is nothing to do. */
export function QuietTile({ summary, onOpen }: { summary: RepositorySummary; onOpen: (name: string) => void }) {
  const { repo } = summary;
  return (
    <div className="relative flex items-center gap-3 rounded-lg border border-line-muted p-3 hover:bg-hover">
      <Avatar src={summary.ownerAvatarUrl} size={24} square alt="" />
      <TileLink name={repo.nameWithOwner} onOpen={onOpen} className="min-w-0 flex-1 truncate text-sm">
        {repo.nameWithOwner}
      </TileLink>
      <span className="flex shrink-0 gap-3 text-xs text-fg-muted">
        <RepoCounts summary={summary} />
      </span>
    </div>
  );
}

function RepoCounts({ summary: { pullRequests, issues } }: { summary: RepositorySummary }) {
  return (
    <>
      <span className="inline-flex items-center gap-1" title={`${pullRequests.merged} merged pull requests`}>
        <GitMergeIcon size={14} className="text-done" />
        {pullRequests.merged}
        <span className="sr-only"> merged pull requests</span>
      </span>
      <span className="inline-flex items-center gap-1" title={`${issues.open} open issues`}>
        <IssueOpenedIcon size={14} className="text-open" />
        {issues.open}
        <span className="sr-only"> open issues</span>
      </span>
    </>
  );
}
