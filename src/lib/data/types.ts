import type {
  IssueList,
  IssueQuery,
  OpenPullRequest,
  PaletteEntry,
  Paginated,
  PullRequest,
  PullRequestList,
  PullRequestQuery,
  RepoQuery,
  RepositoryOverview,
  RepositorySummary,
  SyncStatus,
} from "@/types/domain";

export const PAGE_SIZE = 25;
/** How many repos the lists offer as one-click filters. */
export const TOP_REPOS = 12;
/** How many finished PRs, open issues and closed issues a repo page shows. */
export const OVERVIEW_SIZE = 8;

/**
 * Everything pages may read. An instance is bound to one user, and no method
 * takes a user id, so a caller cannot ask for someone else's rows. Items from
 * before the history limit (SyncStatus.historySince) are left out everywhere.
 */
export interface UserData {
  /**
   * Every open PR, newest activity first. Leaves out what nobody can act on:
   * archived repos, and PRs or repos GitHub no longer returns.
   */
  listOpenPullRequests(): Promise<OpenPullRequest[]>;
  /** The latest merges first. */
  listRecentlyMerged(limit: number): Promise<PullRequest[]>;
  listPullRequests(query: PullRequestQuery): Promise<PullRequestList>;
  listIssues(query: IssueQuery): Promise<IssueList>;
  listRepositories(query: RepoQuery): Promise<Paginated<RepositorySummary>>;
  /** Null when the user has nothing in a repo of that name. Ignores case. */
  getRepository(nameWithOwner: string): Promise<RepositoryOverview | null>;
  /** Names of all the user's repos, A to Z, for the repo filter. */
  listRepoNames(): Promise<string[]>;
  /** Every PR, issue and repo, newest activity first. */
  listPaletteEntries(): Promise<PaletteEntry[]>;
  getSyncStatus(): Promise<SyncStatus>;
}
