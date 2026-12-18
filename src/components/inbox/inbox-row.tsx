import {
  AlertIcon,
  CheckCircleIcon,
  ClockIcon,
  CodeReviewIcon,
  CommentIcon,
  DependabotIcon,
  DotFillIcon,
  FileDiffIcon,
  GitPullRequestDraftIcon,
  XCircleIcon,
  type Icon,
} from "@primer/octicons-react";
import { ItemRow } from "@/components/ui/item-row";
import { TimeAgo } from "@/components/ui/time-ago";
import type { ReasonCode } from "@/lib/inbox/classify";
import type { InboxItem } from "@/lib/inbox/group";

/** Decorative: the reason's text is always in the same row. */
const REASON_ICONS: Record<ReasonCode, { icon: Icon; className: string }> = {
  conflicts: { icon: AlertIcon, className: "text-danger" },
  changes_requested: { icon: FileDiffIcon, className: "text-danger" },
  checks_failing: { icon: XCircleIcon, className: "text-danger" },
  rereview_needed: { icon: CodeReviewIcon, className: "text-attention" },
  unanswered_activity: { icon: CommentIcon, className: "text-attention" },
  bot_activity: { icon: DependabotIcon, className: "text-fg-muted" },
  approved: { icon: CheckCircleIcon, className: "text-success" },
  awaiting_review: { icon: ClockIcon, className: "text-fg-muted" },
  checks_pending: { icon: DotFillIcon, className: "text-attention" },
  draft: { icon: GitPullRequestDraftIcon, className: "text-draft" },
};

function ReasonIcon({ code, size }: { code: ReasonCode; size: number }) {
  const { icon: CodeIcon, className } = REASON_ICONS[code];
  return <CodeIcon size={size} className={`shrink-0 ${className}`} />;
}

export function InboxRow({ item, showRepo = true }: { item: InboxItem; showRepo?: boolean }) {
  const { pullRequest, group, reason, otherReasons } = item;
  return (
    <ItemRow
      icon={<ReasonIcon code={reason.code} size={16} />}
      repo={showRepo ? pullRequest.repo.nameWithOwner : undefined}
      number={pullRequest.number}
      title={pullRequest.title}
      href={pullRequest.url}
      meta={
        <>
          <span className={`[overflow-wrap:anywhere] ${group === "needs_you" ? "font-semibold text-fg" : ""}`}>
            {reason.text}
          </span>
          {otherReasons.map((other) => (
            <span key={other.code} className="inline-flex items-center gap-1 [overflow-wrap:anywhere]">
              <ReasonIcon code={other.code} size={12} />
              {other.text}
            </span>
          ))}
          <span className="lg:hidden">
            Updated <TimeAgo date={pullRequest.updatedAt} />
          </span>
        </>
      }
      trailing={
        <span className="w-24 text-right">
          <span className="sr-only">Updated </span>
          <TimeAgo date={pullRequest.updatedAt} />
        </span>
      }
    />
  );
}
