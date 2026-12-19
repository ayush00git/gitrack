import type { IssueQuery, PullRequestQuery } from "@/types/domain";

/** Everything under `data` comes from synced tables and is invalidated when a sync finishes. */
export const queryKeys = {
  data: ["data"] as const,
  inbox: ["data", "inbox"] as const,
  pulls: (query: PullRequestQuery) => ["data", "pulls", query] as const,
  issues: (query: IssueQuery) => ["data", "issues", query] as const,
  /** The latest merges in one repo. */
  merged: (repo: string) => ["data", "merged", repo] as const,
  contributedRepos: ["data", "contributed-repos"] as const,
  repository: (name: string) => ["data", "repository", name.toLowerCase()] as const,
  repoNames: ["data", "repo-names"] as const,
  card: ["data", "card"] as const,
  palette: ["data", "palette"] as const,
  sync: ["sync"] as const,
};
