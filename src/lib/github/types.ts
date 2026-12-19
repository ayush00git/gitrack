import type { ChecksState, IssueState, Mergeable, PullRequestState } from "@/types/domain";

/*
 * The shapes that queries.ts asks for. Connections can be null even where the
 * schema rarely shows it: that is how GitHub reports a part that failed.
 */

type Connection<T> = { nodes: (T | null)[] | null } | null;

export interface RepoNode {
  id: string;
  nameWithOwner: string;
  url: string;
  isArchived: boolean;
  owner: { avatarUrl: string };
}

/** Just enough of a PR or issue to count it. */
export interface DiscoveredNode {
  id: string;
  state: PullRequestState | IssueState;
  updatedAt: string;
  author: { databaseId?: number | null } | null;
  repository: RepoNode;
  /* Only on PRs. */
  number?: number;
  title?: string;
  url?: string;
  mergedAt?: string | null;
}

export interface HistoryCountsResult {
  pulls: { issueCount: number };
  issues: { issueCount: number };
  olderPulls: { issueCount: number };
  olderIssues: { issueCount: number };
}

interface LinkedNode {
  number: number;
  title: string;
  url: string;
  state: PullRequestState | IssueState;
  repository: { nameWithOwner: string };
}

export type LinkedConnection = { totalCount: number; nodes: (LinkedNode | null)[] | null } | null;

export interface ActorNode {
  __typename: string;
  login: string;
  /** Only on users. */
  databaseId?: number | null;
}

export interface PullRequestNode {
  id: string;
  number: number;
  title: string;
  url: string;
  state: PullRequestState;
  isDraft: boolean;
  createdAt: string;
  updatedAt: string;
  closedAt: string | null;
  mergedAt: string | null;
  reviewDecision: "APPROVED" | "CHANGES_REQUESTED" | "REVIEW_REQUIRED" | null;
  repository: RepoNode;
  closingIssuesReferences: LinkedConnection;
}

export interface ReviewNode {
  state: "APPROVED" | "CHANGES_REQUESTED" | "COMMENTED" | "DISMISSED" | "PENDING";
  submittedAt: string | null;
  author: ActorNode | null;
}

interface StateCount {
  state: string;
  count: number;
}

export interface OpenPullRequestNode extends PullRequestNode {
  mergeable: Mergeable;
  latestOpinionatedReviews: Connection<ReviewNode>;
  commits: Connection<{
    commit: {
      committedDate: string;
      author: { name: string | null; user: { databaseId: number | null } | null } | null;
    };
  }>;
  headCommit: Connection<{
    commit: {
      statusCheckRollup: {
        state: ChecksState;
        contexts: {
          checkRunCountsByState: StateCount[] | null;
          statusContextCountsByState: StateCount[] | null;
        } | null;
      } | null;
    };
  }>;
  timelineItems: Connection<{ createdAt: string; actor: ActorNode | null }>;
  comments: Connection<{ createdAt: string; author: ActorNode | null }>;
  reviews: Connection<ReviewNode>;
  reviewThreads: Connection<{
    comments: Connection<{
      state: "PENDING" | "SUBMITTED";
      createdAt: string;
      publishedAt: string | null;
      author: ActorNode | null;
    }>;
  }>;
}

export interface IssueNode {
  id: string;
  number: number;
  title: string;
  url: string;
  state: IssueState;
  stateReason: string | null;
  createdAt: string;
  updatedAt: string;
  closedAt: string | null;
  repository: RepoNode;
  closedByPullRequestsReferences: LinkedConnection;
}

export interface SearchResult<T> {
  search: {
    issueCount: number;
    pageInfo: { hasNextPage: boolean; endCursor: string | null };
    nodes: (T | null)[] | null;
  };
}

export interface NodesResult<T> {
  nodes: (T | null)[];
}

export interface ViewerResult {
  viewer: { databaseId: number | null; login: string; name: string | null; avatarUrl: string };
}

export type CountsResult = Record<"openPulls" | "closedPulls" | "issues" | "openIssues", { issueCount: number }>;
