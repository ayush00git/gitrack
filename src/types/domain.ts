/**
 * Shared domain types. Dates are ISO 8601 strings, so every type here can cross
 * the server/client boundary and HTTP unchanged.
 */

export type PullRequestState = "OPEN" | "MERGED" | "CLOSED";
export type IssueState = "OPEN" | "CLOSED";

/** GitHub computes this lazily. UNKNOWN means "not known yet", never "conflict". */
export type Mergeable = "MERGEABLE" | "CONFLICTING" | "UNKNOWN";

/**
 * From GitHub's reviewDecision. Repos that don't require reviews return null
 * there, so the sync falls back to reviewers' latest approve/request-changes reviews.
 */
export type ReviewState = "changes_requested" | "approved" | "review_required" | "none";

/** GitHub's StatusState. null means the PR has no checks. */
export type ChecksState = "SUCCESS" | "FAILURE" | "ERROR" | "PENDING" | "EXPECTED";

export type ActivityKind = "comment" | "review";

/** A linked issue or PR, which may belong to someone else or to another repo. */
export interface LinkedRef {
  number: number;
  title: string;
  url: string;
  state: PullRequestState | IssueState;
  repo: string;
}

export interface RepoRef {
  nameWithOwner: string;
  url: string;
  isArchived: boolean;
  /** GitHub no longer returns it: deleted, or made private. */
  isUnavailable: boolean;
}

export interface PullRequest {
  id: string;
  repo: RepoRef;
  number: number;
  title: string;
  url: string;
  state: PullRequestState;
  isDraft: boolean;
  createdAt: string;
  updatedAt: string;
  closedAt: string | null;
  mergedAt: string | null;
  /** This PR, or its repo, is no longer on GitHub; shows the last known data. */
  isUnavailable: boolean;
  reviewState: ReviewState;
  /** null when there are no checks, or the PR isn't open (not fetched). */
  checks: { state: ChecksState; failed: number | null; total: number | null } | null;
  linkedIssues: LinkedRef[];
  linkedIssuesCount: number;
}

export interface OtherActivity {
  at: string;
  /** Login, or null when the account was deleted. */
  by: string | null;
  isBot: boolean;
  kind: ActivityKind;
}

/** An open PR with the extra fields the inbox rules need. */
export interface OpenPullRequest extends PullRequest {
  state: "OPEN";
  mergeable: Mergeable;
  changesRequestedBy: string | null;
  changesRequestedAt: string | null;
  /** Last push, comment or review by the PR's author. */
  ownActivityAt: string | null;
  /**
   * Newest comment or review by anyone else. The approval itself is left out: it
   * shows in reviewState and needs no reply. Inline comments left with it count.
   */
  otherActivity: OtherActivity | null;
}

export interface Issue {
  id: string;
  repo: RepoRef;
  number: number;
  title: string;
  url: string;
  state: IssueState;
  stateReason: string | null;
  createdAt: string;
  updatedAt: string;
  closedAt: string | null;
  isUnavailable: boolean;
  closingPullRequests: LinkedRef[];
  closingPullRequestsCount: number;
}

/** A repo the user opened something in, offered in the picker. */
export interface ContributedRepo {
  id: string;
  repo: RepoRef;
  ownerAvatarUrl: string;
  isSelected: boolean;
  pullRequests: { open: number; merged: number; closed: number };
  issues: { open: number; closed: number };
  lastContributionAt: string | null;
}

/** A chosen repo, counted from what was fetched. */
export interface RepositorySummary {
  id: string;
  repo: RepoRef;
  ownerAvatarUrl: string;
  pullRequests: { open: number; merged: number; closed: number };
  issues: { open: number; closed: number };
  lastActivityAt: string;
}

/* Lists ------------------------------------------------------------------ */

export type ItemSort = "updated-desc" | "updated-asc" | "created-desc" | "created-asc";

export interface ItemQuery<State extends string> {
  state: State;
  /** Matches title, repo name or number, ignoring case. */
  search?: string;
  /** Exact nameWithOwner, ignoring case. */
  repo?: string;
  sort: ItemSort;
  /** 1-based. */
  page: number;
}

export type PullRequestQuery = ItemQuery<PullRequestState>;
export type IssueQuery = ItemQuery<IssueState>;

export interface Paginated<T> {
  items: T[];
  page: number;
  pageSize: number;
  total: number;
}

/** Tab counts respect search and repo but not state, so tabs show where matches are. */
export interface ItemList<T, State extends string> extends Paginated<T> {
  counts: Record<State, number>;
}

export type PullRequestList = ItemList<PullRequest, PullRequestState>;
export type IssueList = ItemList<Issue, IssueState>;

export interface InboxData {
  /** Every open PR somebody can act on. */
  pullRequests: OpenPullRequest[];
  /** The chosen repos that have anything in them, latest activity first. */
  repos: RepositorySummary[];
}

/** One repo on its own page. The totals are in `summary`. */
export interface RepositoryOverview {
  summary: RepositorySummary;
  /** All of them. */
  openPullRequests: OpenPullRequest[];
  /** The latest few. */
  finishedPullRequests: PullRequest[];
  openIssues: Issue[];
  closedIssues: Issue[];
}

/** Compact entry for the command palette. */
export type PaletteEntry =
  | { type: "pull"; id: string; repo: string; number: number; title: string; url: string; state: PullRequestState; isDraft: boolean }
  | { type: "issue"; id: string; repo: string; number: number; title: string; url: string; state: IssueState; stateReason: string | null }
  | { type: "repo"; id: string; repo: string; url: string };

/* Sync ------------------------------------------------------------------- */

export type SyncStatusValue = "idle" | "running" | "error";
/** "discovering" lists the repos, "older" goes further back; the rest is a normal sync. */
export type SyncPhase = "discovering" | "fetching" | "older" | "finishing";

export type SyncErrorCode =
  /** Token expired or revoked: the user must sign in again. */
  | "auth"
  | "rate_limit"
  /** GitHub is down, timing out or unreachable. */
  | "github_unavailable"
  | "unknown";

/** The sync succeeded, but the user should know something is incomplete. */
export type SyncWarning =
  | { code: "partial_data"; count: number }
  | { code: "items_unavailable"; count: number };

export interface SyncStatus {
  status: SyncStatusValue;
  /** When the list of repos to choose from was last refreshed. */
  discoveredAt: string | null;
  selectedRepos: number;
  /** Chosen repos whose items haven't been fetched yet. */
  pendingRepos: number;
  /** Items that weren't updated since then are left out; null means nothing is. */
  historySince: string | null;
  phase: SyncPhase | null;
  progress: { done: number; total: number | null };
  lastSyncedAt: string | null;
  lastAttemptAt: string | null;
  error: { code: SyncErrorCode; retryAt: string | null } | null;
  warnings: SyncWarning[];
}

/* Profile card ----------------------------------------------------------- */

/** A merged PR as kept for the card. */
export interface RecentMerge {
  number: number;
  title: string;
  url: string;
  mergedAt: string;
}

export interface CardSettings {
  /** Only then can anyone else see the card. */
  isEnabled: boolean;
  includesOwnRepos: boolean;
  /** Every repo with a merged PR, most merged first. */
  projects: { id: string; name: string; merged: number; isOwn: boolean; isHidden: boolean }[];
  /** Where the rows of the card lead, in their order. */
  links: string[];
}

/** Never carries a token. */
export interface CurrentUser {
  id: string;
  login: string;
  name: string | null;
  avatarUrl: string;
}
