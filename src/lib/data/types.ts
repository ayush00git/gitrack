import type {
  IssueList,
  IssueQuery,
  OpenPullRequest,
  PaletteEntry,
  Paginated,
  PullRequestList,
  PullRequestQuery,
  RepoQuery,
  RepositorySummary,
  SyncStatus,
} from "@/types/domain";

export const PAGE_SIZE = 25;

/**
 * Everything pages may read. An instance is bound to one user, and no method
 * takes a user id, so a caller cannot ask for someone else's rows.
 */
export interface UserData {
  /**
   * Every open PR, newest activity first. Leaves out what nobody can act on:
   * archived repos, and PRs or repos GitHub no longer returns.
   */
  listOpenPullRequests(): Promise<OpenPullRequest[]>;
  listPullRequests(query: PullRequestQuery): Promise<PullRequestList>;
  listIssues(query: IssueQuery): Promise<IssueList>;
  listRepositories(query: RepoQuery): Promise<Paginated<RepositorySummary>>;
  /** Names of all the user's repos, A to Z, for the repo filter. */
  listRepoNames(): Promise<string[]>;
  /** Every PR, issue and repo, newest activity first. */
  listPaletteEntries(): Promise<PaletteEntry[]>;
  getSyncStatus(): Promise<SyncStatus>;
}
