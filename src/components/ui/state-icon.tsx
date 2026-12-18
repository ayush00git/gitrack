import {
  GitMergeIcon,
  GitPullRequestClosedIcon,
  GitPullRequestDraftIcon,
  GitPullRequestIcon,
  IssueClosedIcon,
  IssueOpenedIcon,
  SkipIcon,
  type Icon,
} from "@primer/octicons-react";
import type { IssueState, PullRequestState } from "@/types/domain";

interface StateVisual {
  icon: Icon;
  className: string;
  label: string;
}

export function pullRequestVisual(state: PullRequestState, isDraft: boolean): StateVisual {
  if (state === "MERGED") return { icon: GitMergeIcon, className: "text-done", label: "Merged pull request" };
  if (state === "CLOSED") {
    return { icon: GitPullRequestClosedIcon, className: "text-closed", label: "Closed pull request" };
  }
  if (isDraft) return { icon: GitPullRequestDraftIcon, className: "text-draft", label: "Draft pull request" };
  return { icon: GitPullRequestIcon, className: "text-open", label: "Open pull request" };
}

export function issueVisual(state: IssueState, stateReason: string | null): StateVisual {
  if (state === "OPEN") return { icon: IssueOpenedIcon, className: "text-open", label: "Open issue" };
  if (stateReason === "NOT_PLANNED" || stateReason === "DUPLICATE") {
    return {
      icon: SkipIcon,
      className: "text-fg-muted",
      label: stateReason === "DUPLICATE" ? "Closed as duplicate" : "Closed as not planned",
    };
  }
  return { icon: IssueClosedIcon, className: "text-done", label: "Closed issue" };
}

/** Each state has its own shape and a text label, so colour is never the only signal. */
export function PullRequestStateIcon({ state, isDraft }: { state: PullRequestState; isDraft: boolean }) {
  const { icon: StateIcon, className, label } = pullRequestVisual(state, isDraft);
  return <StateIcon className={className} aria-label={label} />;
}

export function IssueStateIcon({ state, stateReason }: { state: IssueState; stateReason: string | null }) {
  const { icon: StateIcon, className, label } = issueVisual(state, stateReason);
  return <StateIcon className={className} aria-label={label} />;
}
