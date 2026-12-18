import type {
  ContributedRepo,
  IssueList,
  IssueQuery,
  OpenPullRequest,
  PaletteEntry,
  PullRequest,
  PullRequestList,
  PullRequestQuery,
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
 * takes a user id, so a caller cannot ask for someone else's rows. Only
 * listContributedRepos() looks beyond the chosen repos, and items from before the
 * history limit (SyncStatus.historySince) are left out everywhere.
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
  /** Every repo the user opened something in, chosen or not, latest first. */
  listContributedRepos(): Promise<ContributedRepo[]>;
  /** The chosen repos with the latest activity. */
  listActiveRepos(limit: number): Promise<RepositorySummary[]>;
  /** Null when no chosen repo of that name has anything in it. Ignores case. */
  getRepository(nameWithOwner: string): Promise<RepositoryOverview | null>;
  /** Names of the chosen repos, A to Z, for the repo filter. */
  listRepoNames(): Promise<string[]>;
  /** Every PR, issue and chosen repo, newest activity first. */
  listPaletteEntries(): Promise<PaletteEntry[]>;
  getSyncStatus(): Promise<SyncStatus>;
}
