import type { OpenPullRequest, OtherActivity } from "@/types/domain";

export type InboxGroup = "needs_you" | "waiting" | "draft";

export type ReasonCode =
  | "conflicts"
  | "changes_requested"
  | "checks_failing"
  | "rereview_needed"
  | "unanswered_activity"
  | "bot_activity"
  | "approved"
  | "awaiting_review"
  | "checks_pending"
  | "draft";

export interface Reason {
  code: ReasonCode;
  /** Plain words for a person. May contain GitHub logins, so render it as text. */
  text: string;
}

export interface Classification {
  group: InboxGroup;
  reason: Reason;
  /** Also true, in the same priority order. */
  otherReasons: Reason[];
}

/**
 * Decides which inbox group an open PR belongs to, and why.
 *
 * Draft wins over everything: the author has parked the PR. Its problems are
 * still listed in otherReasons.
 *
 * Otherwise any problem puts the PR in "needs you". The order is what the
 * author should do first:
 *  1. conflicts: nothing can merge until they're resolved, GitHub skips
 *     pull_request workflows meanwhile, and resolving them changes the code
 *     that the next steps work on.
 *  2. changes_requested: a reviewer has said what to change. That work will
 *     rerun the checks, so it comes before fixing them.
 *  3. checks_failing: worth fixing before asking anyone to look again.
 *  4. rereview_needed: changes were requested and the author has pushed or
 *     replied since. GitHub keeps the PR blocked until that reviewer looks
 *     again, so the author still has to ask.
 *  5. unanswered_activity: a person spoke last. It may only need a short
 *     reply, and it doesn't block the merge by itself.
 *  6. bot_activity: a bot spoke last. Some projects review through bots, so it
 *     counts, but nobody is waiting for a reply.
 *
 * With no problems, the PR is waiting on others: approved, or awaiting review.
 *
 * mergeable UNKNOWN adds no reason: GitHub hasn't worked it out, so we claim
 * neither a conflict nor the absence of one.
 */
export function classifyPullRequest(pr: OpenPullRequest): Classification {
  const problems = findProblems(pr);

  if (pr.isDraft) {
    return {
      group: "draft",
      reason: { code: "draft", text: "Not marked ready for review" },
      otherReasons: problems,
    };
  }

  const [first, ...rest] = problems;
  if (first) return { group: "needs_you", reason: first, otherReasons: rest };

  const checksPending = pr.checks?.state === "PENDING" || pr.checks?.state === "EXPECTED";
  return {
    group: "waiting",
    reason:
      pr.reviewState === "approved"
        ? { code: "approved", text: "Approved, waiting for a maintainer to merge" }
        : { code: "awaiting_review", text: "Waiting for review" },
    otherReasons: checksPending ? [{ code: "checks_pending", text: "Checks still running" }] : [],
  };
}

/** In the priority order documented on classifyPullRequest. */
function findProblems(pr: OpenPullRequest): Reason[] {
  const review = changesRequestedReason(pr);
  const problems: (Reason | null)[] = [
    pr.mergeable === "CONFLICTING" ? { code: "conflicts", text: "Has merge conflicts" } : null,
    review?.code === "changes_requested" ? review : null,
    failingChecksReason(pr.checks),
    review?.code === "rereview_needed" ? review : null,
    unansweredReason(pr),
  ];
  return problems.filter((reason) => reason !== null);
}

function changesRequestedReason(pr: OpenPullRequest): Reason | null {
  if (pr.reviewState !== "changes_requested") return null;
  const request = `${actorName(pr.changesRequestedBy)} requested changes`;
  if (pr.changesRequestedAt && isAfter(pr.ownActivityAt, pr.changesRequestedAt)) {
    return {
      code: "rereview_needed",
      text: `${request}. You've pushed or replied since, so ask for another review.`,
    };
  }
  return { code: "changes_requested", text: request };
}

function failingChecksReason(checks: OpenPullRequest["checks"]): Reason | null {
  if (checks?.state !== "FAILURE" && checks?.state !== "ERROR") return null;
  return { code: "checks_failing", text: failingChecksText(checks.failed, checks.total) };
}

function failingChecksText(failed: number | null, total: number | null): string {
  // The counts can be missing, or lag behind the overall state.
  if (!failed) return "Checks failing";
  if (total !== null && total >= failed) return `${failed} of ${total} ${total === 1 ? "check" : "checks"} failing`;
  return `${failed} ${failed === 1 ? "check" : "checks"} failing`;
}

function unansweredReason(pr: OpenPullRequest): Reason | null {
  const activity = pr.otherActivity;
  if (!activity || isChangesRequest(pr, activity)) return null;

  const action = activity.kind === "review" ? "reviewed" : "commented";
  const who = actorName(activity.by, activity.isBot);
  const isBot = activity.isBot || (activity.by?.endsWith("[bot]") ?? false);
  const code = isBot ? "bot_activity" : "unanswered_activity";
  if (pr.ownActivityAt === null) {
    return { code, text: `${who} ${action}, and you haven't replied yet` };
  }
  if (!isAfter(activity.at, pr.ownActivityAt)) return null;
  return { code, text: `${who} ${action} after your last update` };
}

/**
 * True when the latest activity is the review that requested changes, which
 * already has its own reason. Approvals need no such test: the sync leaves
 * them out of otherActivity.
 */
function isChangesRequest(pr: OpenPullRequest, activity: OtherActivity): boolean {
  if (pr.reviewState !== "changes_requested" || activity.kind !== "review") return false;
  return pr.changesRequestedAt === null || !isAfter(activity.at, pr.changesRequestedAt);
}

function isAfter(a: string | null, b: string): boolean {
  return a !== null && Date.parse(a) > Date.parse(b);
}

/** GitHub's REST API writes bot logins as "name[bot]", GraphQL as "name". */
function actorName(login: string | null, isBot = false): string {
  if (!login) return "Someone";
  const name = login.replace(/\[bot\]$/, "");
  return isBot || name !== login ? `${name} (bot)` : name;
}
