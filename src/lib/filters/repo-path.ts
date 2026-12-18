import { parseIssueQuery, parsePullRequestQuery, toQueryString } from "./url-state";

/** Where a repo leads inside gitrack: its pull requests, or its issues if that is all it has. */
export function repoPath(repo: string, has: { hasPullRequests: boolean; hasIssues: boolean }): string {
  const defaults = new URLSearchParams();
  return !has.hasPullRequests && has.hasIssues
    ? `/issues${toQueryString({ ...parseIssueQuery(defaults), repo })}`
    : `/pulls${toQueryString({ ...parsePullRequestQuery(defaults), repo })}`;
}
