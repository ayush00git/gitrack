import type { issues, pullRequests, repos } from "@/db/schema";
import type { Issue, OpenPullRequest, PullRequest, RepoRef } from "@/types/domain";

type RepoRow = typeof repos.$inferSelect;
type PullRequestRow = typeof pullRequests.$inferSelect;
type IssueRow = typeof issues.$inferSelect;

export const toIso = (date: Date | null): string | null => date?.toISOString() ?? null;

export function toRepoRef(repo: RepoRow): RepoRef {
  return {
    nameWithOwner: repo.nameWithOwner,
    url: repo.url,
    isArchived: repo.isArchived,
    isUnavailable: repo.unavailableAt !== null,
  };
}

/** Fields that PRs and issues share. */
function toItem(row: PullRequestRow | IssueRow, repo: RepoRow) {
  return {
    id: row.githubId,
    repo: toRepoRef(repo),
    number: row.number,
    title: row.title,
    url: row.url,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    closedAt: toIso(row.closedAt),
    isUnavailable: row.unavailableAt !== null || repo.unavailableAt !== null,
  };
}

export function toPullRequest(row: PullRequestRow, repo: RepoRow): PullRequest {
  return {
    ...toItem(row, repo),
    state: row.state,
    isDraft: row.isDraft,
    mergedAt: toIso(row.mergedAt),
    reviewState: row.reviewState,
    checks: row.checksState && { state: row.checksState, failed: row.checksFailed, total: row.checksTotal },
    linkedIssues: row.linkedIssues,
    linkedIssuesCount: row.linkedIssuesCount,
  };
}

export function toOpenPullRequest(row: PullRequestRow, repo: RepoRow): OpenPullRequest {
  return {
    ...toPullRequest(row, repo),
    state: "OPEN",
    mergeable: row.mergeable,
    changesRequestedBy: row.changesRequestedBy,
    changesRequestedAt: toIso(row.changesRequestedAt),
    ownActivityAt: toIso(row.ownActivityAt),
    otherActivity:
      row.otherActivityAt && row.otherActivityKind
        ? {
            at: row.otherActivityAt.toISOString(),
            by: row.otherActivityBy,
            isBot: row.otherActivityIsBot ?? false,
            kind: row.otherActivityKind,
          }
        : null,
  };
}

export function toIssue(row: IssueRow, repo: RepoRow): Issue {
  return {
    ...toItem(row, repo),
    state: row.state,
    stateReason: row.stateReason,
    closingPullRequests: row.closingPullRequests,
    closingPullRequestsCount: row.closingPullRequestsCount,
  };
}
