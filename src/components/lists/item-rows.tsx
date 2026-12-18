import { ItemRow } from "@/components/ui/item-row";
import { IssueStateIcon, issueVisual, PullRequestStateIcon } from "@/components/ui/state-icon";
import { TimeAgo } from "@/components/ui/time-ago";
import type { Issue, PullRequest } from "@/types/domain";
import { AvailabilityNote, LinkedRefs, StatusText, UpdatedAt } from "./item-meta";
import { checksVisual, reviewVisual } from "./pull-request-status";

interface RowOptions {
  /** For narrow places where every row is from the same repo: no repo name and no columns. */
  isCompact?: boolean;
}

/** Fixed width, so that the dates line up from row to row. */
function UpdatedColumn({ date }: { date: string }) {
  return (
    <span className="w-24 text-right">
      <span className="sr-only">Updated </span>
      <TimeAgo date={date} />
    </span>
  );
}

export function PullRequestRow({ item, isCompact = false }: { item: PullRequest } & RowOptions) {
  const review = reviewVisual(item);
  const checks = checksVisual(item);
  return (
    <ItemRow
      icon={<PullRequestStateIcon state={item.state} isDraft={item.isDraft} />}
      repo={isCompact ? undefined : item.repo.nameWithOwner}
      number={item.number}
      title={item.title}
      href={item.url}
      meta={
        <>
          {item.state === "OPEN" && item.isDraft && <span>Draft</span>}
          <span className={isCompact ? "contents" : "contents lg:hidden"}>
            {review && <StatusText {...review} />}
            {checks && <StatusText {...checks} />}
            <UpdatedAt date={item.updatedAt} />
          </span>
          <LinkedRefs
            kind="issue"
            refs={item.linkedIssues}
            count={item.linkedIssuesCount}
            repo={item.repo.nameWithOwner}
          />
          <AvailabilityNote isUnavailable={item.isUnavailable} isArchived={!isCompact && item.repo.isArchived} />
        </>
      }
      trailing={
        isCompact ? undefined : (
          <>
            <span className="w-36">{review && <StatusText {...review} />}</span>
            {item.state === "OPEN" && <span className="w-40">{checks && <StatusText {...checks} />}</span>}
            <UpdatedColumn date={item.updatedAt} />
          </>
        )
      }
    />
  );
}

export function IssueRow({ item, isCompact = false }: { item: Issue } & RowOptions) {
  // Issues closed before GitHub recorded reasons have none, so don't claim one.
  const closedText =
    item.stateReason === "COMPLETED" ? "Closed as completed" : issueVisual(item.state, item.stateReason).label;
  const linked = (
    <LinkedRefs
      kind="pull"
      refs={item.closingPullRequests}
      count={item.closingPullRequestsCount}
      repo={item.repo.nameWithOwner}
    />
  );
  return (
    <ItemRow
      icon={<IssueStateIcon state={item.state} stateReason={item.stateReason} />}
      repo={isCompact ? undefined : item.repo.nameWithOwner}
      number={item.number}
      title={item.title}
      href={item.url}
      meta={
        <>
          {item.state === "CLOSED" && <span>{closedText}</span>}
          {linked}
          <span className={isCompact ? "contents" : "contents lg:hidden"}>
            <UpdatedAt date={item.updatedAt} />
          </span>
          <AvailabilityNote isUnavailable={item.isUnavailable} isArchived={!isCompact && item.repo.isArchived} />
        </>
      }
      trailing={isCompact ? undefined : <UpdatedColumn date={item.updatedAt} />}
    />
  );
}
