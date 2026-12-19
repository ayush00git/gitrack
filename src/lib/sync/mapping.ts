import type { issues, pullRequests, repos } from "@/db/schema";
import type {
  ActorNode,
  IssueNode,
  LinkedConnection,
  OpenPullRequestNode,
  PullRequestNode,
  RepoNode,
  ReviewNode,
} from "@/lib/github/types";
import type { ActivityKind, LinkedRef, ReviewState } from "@/types/domain";

export type RepoRow = Omit<typeof repos.$inferInsert, "userId">;
export type RepoTotals = Required<
  Pick<RepoRow, "openPulls" | "mergedPulls" | "closedPulls" | "openIssues" | "closedIssues" | "lastContributionAt">
> &
  Pick<RepoRow, "lastMergedNumber" | "lastMergedTitle" | "lastMergedUrl" | "lastMergedAt">;
export type PullRequestRow = Omit<typeof pullRequests.$inferInsert, "userId">;
export type IssueRow = Omit<typeof issues.$inferInsert, "userId">;

interface Activity {
  at: Date;
  author: ActorNode | null;
  kind: ActivityKind;
}

const FAILED_CHECK_STATES = new Set(["FAILURE", "ERROR", "TIMED_OUT", "CANCELLED", "ACTION_REQUIRED", "STARTUP_FAILURE"]);

const REVIEW_DECISIONS: Record<NonNullable<PullRequestNode["reviewDecision"]>, ReviewState> = {
  APPROVED: "approved",
  CHANGES_REQUESTED: "changes_requested",
  REVIEW_REQUIRED: "review_required",
};

const toDate = (iso: string | null) => (iso === null ? null : new Date(iso));

/** The nodes GitHub did return. A failed connection or node is null. */
function present<T>(connection: { nodes: (T | null)[] | null } | null): T[] {
  return connection?.nodes?.filter((node) => node !== null) ?? [];
}

function latest(dates: Date[]): Date | null {
  return dates.length === 0 ? null : new Date(Math.max(...dates.map((date) => date.getTime())));
}

export function toRepoRow(repo: RepoNode): RepoRow {
  return {
    githubId: repo.id,
    nameWithOwner: repo.nameWithOwner,
    url: repo.url,
    isArchived: repo.isArchived,
    ownerAvatarUrl: repo.owner.avatarUrl,
    unavailableAt: null,
  };
}

function toLinkedRefs(connection: LinkedConnection): { refs: LinkedRef[]; total: number } {
  const refs = present(connection).map(({ number, title, url, state, repository }) => ({
    number,
    title,
    url,
    state,
    repo: repository.nameWithOwner,
  }));
  return { refs, total: connection?.totalCount ?? 0 };
}

/**
 * A PR from a light query. The fields only open PRs have are reset. The review state is
 * left out when GitHub makes no decision, so the last one known from when it was open stays.
 */
export function toPullRequestRow(node: PullRequestNode): PullRequestRow {
  const linked = toLinkedRefs(node.closingIssuesReferences);
  return {
    githubId: node.id,
    repoGithubId: node.repository.id,
    number: node.number,
    title: node.title,
    url: node.url,
    state: node.state,
    isDraft: node.isDraft,
    createdAt: new Date(node.createdAt),
    updatedAt: new Date(node.updatedAt),
    closedAt: toDate(node.closedAt),
    mergedAt: toDate(node.mergedAt),
    unavailableAt: null,
    ...(node.reviewDecision && { reviewState: REVIEW_DECISIONS[node.reviewDecision] }),
    linkedIssues: linked.refs,
    linkedIssuesCount: linked.total,
    mergeable: "UNKNOWN",
    checksState: null,
    checksFailed: null,
    checksTotal: null,
    changesRequestedBy: null,
    changesRequestedAt: null,
    ownActivityAt: null,
    otherActivityAt: null,
    otherActivityBy: null,
    otherActivityIsBot: null,
    otherActivityKind: null,
  };
}

function toChecks(node: OpenPullRequestNode): Pick<PullRequestRow, "checksState" | "checksFailed" | "checksTotal"> {
  const rollup = present(node.headCommit)[0]?.commit.statusCheckRollup;
  if (!rollup) return { checksState: null, checksFailed: null, checksTotal: null };
  const { checkRunCountsByState: runs, statusContextCountsByState: statuses } = rollup.contexts ?? {};
  if (!runs && !statuses) return { checksState: rollup.state, checksFailed: null, checksTotal: null };
  let failed = 0;
  let total = 0;
  for (const { state, count } of [...(runs ?? []), ...(statuses ?? [])]) {
    total += count;
    if (FAILED_CHECK_STATES.has(state)) failed += count;
  }
  return { checksState: rollup.state, checksFailed: failed, checksTotal: total };
}

function toReviewState(node: OpenPullRequestNode, opinions: ReviewNode[]): ReviewState {
  if (node.reviewDecision) return REVIEW_DECISIONS[node.reviewDecision];
  if (opinions.some(({ state }) => state === "CHANGES_REQUESTED")) return "changes_requested";
  if (opinions.some(({ state }) => state === "APPROVED")) return "approved";
  return "none";
}

function isBot(author: ActorNode | null): boolean {
  return author !== null && (author.__typename === "Bot" || author.login.endsWith("[bot]"));
}

/** Every comment, review and inline review comment that counts as activity. */
function listActivity(node: OpenPullRequestNode): Activity[] {
  const activity: Activity[] = present(node.comments).map(({ createdAt, author }) => ({
    at: new Date(createdAt),
    author,
    kind: "comment",
  }));
  for (const { state, submittedAt, author } of present(node.reviews)) {
    // An approval needs no reply. A pending review is an unsent draft.
    if (state === "APPROVED" || state === "PENDING" || !submittedAt) continue;
    activity.push({ at: new Date(submittedAt), author, kind: "review" });
  }
  for (const comment of present(node.reviewThreads).flatMap((thread) => present(thread.comments))) {
    if (comment.state === "PENDING") continue;
    // A drafted comment only reaches others once it is published.
    activity.push({ at: new Date(comment.publishedAt ?? comment.createdAt), author: comment.author, kind: "review" });
  }
  return activity;
}

/**
 * When the author last pushed. GitHub no longer exposes push times, so this uses commit
 * dates, with two limits: a commit made long before it was pushed looks older than it is
 * (force pushes do have a real time, so those are read too), and the date comes from the
 * author's own clock, so it is capped at the PR's last update.
 */
function listOwnPushes(node: OpenPullRequestNode, viewerId: number): Date[] {
  const updatedAt = new Date(node.updatedAt).getTime();
  const commits = present(node.commits)
    .filter(({ commit: { author } }) => {
      if (author?.user) return author.user.databaseId === viewerId;
      // No account uses the commit's email. On the author's own PR that is most likely
      // the author, except for bots, which never have a user here.
      return !author?.name?.endsWith("[bot]");
    })
    .map(({ commit }) => new Date(Math.min(new Date(commit.committedDate).getTime(), updatedAt)));
  const forcePushes = present(node.timelineItems)
    .filter(({ actor }) => actor?.databaseId === viewerId)
    .map(({ createdAt }) => new Date(createdAt));
  return [...commits, ...forcePushes];
}

/** A PR from the full query. `viewerId` is the numeric id of the user, who is its author. */
export function toOpenPullRequestRow(node: OpenPullRequestNode, viewerId: number): PullRequestRow {
  const opinions = present(node.latestOpinionatedReviews);
  const reviewState = toReviewState(node, opinions);
  const light = toPullRequestRow(node);
  if (node.state !== "OPEN") return reviewState === "none" ? light : { ...light, reviewState };

  const changesRequested = opinions
    .filter(({ state }) => state === "CHANGES_REQUESTED")
    .sort((a, b) => (b.submittedAt ?? "").localeCompare(a.submittedAt ?? ""))[0];
  const activity = listActivity(node);
  const isOwn = ({ author }: Activity) => author?.databaseId === viewerId;
  const own = activity.filter(isOwn).map(({ at }) => at);
  const other = activity.filter((item) => !isOwn(item)).sort((a, b) => b.at.getTime() - a.at.getTime())[0];
  return {
    ...light,
    ...toChecks(node),
    reviewState,
    mergeable: node.mergeable,
    changesRequestedBy: changesRequested?.author?.login ?? null,
    changesRequestedAt: toDate(changesRequested?.submittedAt ?? null),
    ownActivityAt: latest([...listOwnPushes(node, viewerId), ...own]),
    otherActivityAt: other?.at ?? null,
    otherActivityBy: other?.author?.login ?? null,
    otherActivityIsBot: other ? isBot(other.author) : null,
    otherActivityKind: other?.kind ?? null,
  };
}

export function toIssueRow(node: IssueNode): IssueRow {
  const linked = toLinkedRefs(node.closedByPullRequestsReferences);
  return {
    githubId: node.id,
    repoGithubId: node.repository.id,
    number: node.number,
    title: node.title,
    url: node.url,
    state: node.state,
    stateReason: node.stateReason,
    createdAt: new Date(node.createdAt),
    updatedAt: new Date(node.updatedAt),
    closedAt: toDate(node.closedAt),
    unavailableAt: null,
    closingPullRequests: linked.refs,
    closingPullRequestsCount: linked.total,
  };
}
