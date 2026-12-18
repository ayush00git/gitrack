import { ArchiveIcon, CircleSlashIcon } from "@primer/octicons-react";
import { issueVisual, pullRequestVisual } from "@/components/ui/state-icon";
import { TimeAgo } from "@/components/ui/time-ago";
import type { LinkedRef, RepoRef } from "@/types/domain";
import type { StatusVisual } from "./pull-request-status";

/** Pieces of a list row's second line. */

const ICON_SIZE = 14;

export function StatusText({ icon: StatusIcon, className, label }: StatusVisual) {
  return (
    <span className="inline-flex items-center gap-1">
      <StatusIcon size={ICON_SIZE} className={className} />
      {label}
    </span>
  );
}

export function UpdatedAt({ date }: { date: string }) {
  return (
    <span>
      Updated <TimeAgo date={date} />
    </span>
  );
}

export function AvailabilityNote({ isUnavailable, isArchived }: Pick<RepoRef, "isUnavailable" | "isArchived">) {
  return (
    <>
      {isUnavailable && (
        <StatusText icon={CircleSlashIcon} className="text-fg-muted" label="No longer available on GitHub" />
      )}
      {isArchived && <StatusText icon={ArchiveIcon} className="text-fg-muted" label="Archived repository" />}
    </>
  );
}

function refVisual({ state }: LinkedRef, kind: "pull" | "issue") {
  // A linked issue comes without its close reason, so it gets the plain closed icon.
  return kind === "pull" || state === "MERGED" ? pullRequestVisual(state, false) : issueVisual(state, null);
}

const PULL_STATE_TEXT = { OPEN: "Open", MERGED: "Merged", CLOSED: "Closed" };

interface LinkedRefsProps {
  kind: "pull" | "issue";
  refs: LinkedRef[];
  /** May be higher than the number of refs synced. */
  count: number;
  /** The row's own repo; refs from elsewhere show theirs. */
  repo: string;
}

/** Links to the issues a PR closes, or the PRs that close an issue. */
export function LinkedRefs({ kind, refs, count, repo }: LinkedRefsProps) {
  const hidden = count - refs.length;
  return (
    <>
      {refs.map((ref) => {
        const { icon: RefIcon, className, label } = refVisual(ref, kind);
        const name = ref.repo.toLowerCase() === repo.toLowerCase() ? `#${ref.number}` : `${ref.repo}#${ref.number}`;
        return (
          <a
            key={ref.url}
            href={ref.url}
            title={ref.title}
            className="relative z-1 inline-flex items-center gap-1 text-fg-muted [overflow-wrap:anywhere] hover:text-accent"
          >
            <RefIcon size={ICON_SIZE} className={`shrink-0 ${className}`} aria-label={kind === "issue" ? label : undefined} />
            <span>
              {kind === "pull" && `${PULL_STATE_TEXT[ref.state]} pull request `}
              {name}
              <span className="sr-only">: {ref.title}</span>
            </span>
          </a>
        );
      })}
      {hidden > 0 && <span>{refs.length > 0 ? `+${hidden} more` : `${hidden} linked`}</span>}
    </>
  );
}
