import {
  CheckIcon,
  CircleIcon,
  DotFillIcon,
  FileDiffIcon,
  type Icon,
  XIcon,
} from "@primer/octicons-react";
import type { PullRequest } from "@/types/domain";

export interface StatusVisual {
  icon: Icon;
  className: string;
  label: string;
}

/** Null when there is nothing to say: a finished PR no longer needs a review. */
export function reviewVisual({ state, reviewState }: Pick<PullRequest, "state" | "reviewState">): StatusVisual | null {
  switch (reviewState) {
    case "approved":
      return { icon: CheckIcon, className: "text-success", label: "Approved" };
    case "changes_requested":
      return { icon: FileDiffIcon, className: "text-danger", label: "Changes requested" };
    case "review_required":
      return state === "OPEN" ? { icon: CircleIcon, className: "text-attention", label: "Review required" } : null;
    case "none":
      return state === "OPEN" ? { icon: CircleIcon, className: "text-fg-muted", label: "No approval yet" } : null;
  }
}

/** Null when the PR has no checks, or isn't open: checks are only synced for open PRs. */
export function checksVisual({ state, checks }: Pick<PullRequest, "state" | "checks">): StatusVisual | null {
  if (state !== "OPEN" || !checks) return null;
  switch (checks.state) {
    case "SUCCESS":
      return { icon: CheckIcon, className: "text-success", label: "Checks pass" };
    case "FAILURE":
    case "ERROR": {
      const { failed, total } = checks;
      const label = failed && total ? `${failed} of ${total} checks failing` : "Checks failing";
      return { icon: XIcon, className: "text-danger", label };
    }
    case "PENDING":
    case "EXPECTED":
      return { icon: DotFillIcon, className: "text-attention", label: "Checks running" };
  }
}
