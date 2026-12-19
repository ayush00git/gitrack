/*
 * Checked against GitHub's public schema. Search uses type ISSUE: it has had the
 * advanced syntax since September 2025, and GitHub lists ISSUE_ADVANCED for removal.
 */

const REPO_FIELDS = `
fragment RepoFields on Repository {
  id
  nameWithOwner
  url
  isArchived
  owner { avatarUrl }
}`;

const PULL_REQUEST_FIELDS = `
fragment PullRequestFields on PullRequest {
  id
  number
  title
  url
  state
  isDraft
  createdAt
  updatedAt
  closedAt
  mergedAt
  reviewDecision
  repository { ...RepoFields }
  closingIssuesReferences(first: 5) {
    totalCount
    nodes { number title url state repository { nameWithOwner } }
  }
}
${REPO_FIELDS}`;

/*
 * The last commit carries the checks. The last ten commits are read because the newest
 * may be someone else's. Approvals are left out of `reviews`, so they can't push an
 * unanswered comment out of the window. A reply in an old thread still shows up:
 * GitHub wraps each one in a COMMENTED review.
 */
const OPEN_PULL_REQUEST_FIELDS = `
fragment ActorFields on Actor {
  __typename
  login
  ... on User { databaseId }
}
fragment OpenPullRequestFields on PullRequest {
  ...PullRequestFields
  mergeable
  latestOpinionatedReviews(last: 50) {
    nodes { state submittedAt author { ...ActorFields } }
  }
  commits(last: 10) {
    nodes {
      commit {
        committedDate
        author { name user { databaseId } }
      }
    }
  }
  headCommit: commits(last: 1) {
    nodes {
      commit {
        statusCheckRollup {
          state
          contexts {
            checkRunCountsByState { state count }
            statusContextCountsByState { state count }
          }
        }
      }
    }
  }
  timelineItems(last: 5, itemTypes: [HEAD_REF_FORCE_PUSHED_EVENT]) {
    nodes {
      ... on HeadRefForcePushedEvent { createdAt actor { ...ActorFields } }
    }
  }
  comments(last: 30) {
    nodes { createdAt author { ...ActorFields } }
  }
  reviews(last: 30, states: [CHANGES_REQUESTED, COMMENTED, DISMISSED]) {
    nodes { state submittedAt author { ...ActorFields } }
  }
  reviewThreads(last: 20) {
    nodes {
      comments(last: 5) {
        nodes { state createdAt publishedAt author { ...ActorFields } }
      }
    }
  }
}
${PULL_REQUEST_FIELDS}`;

const ISSUE_FIELDS = `
fragment IssueFields on Issue {
  id
  number
  title
  url
  state
  stateReason(enableDuplicate: true)
  createdAt
  updatedAt
  closedAt
  repository { ...RepoFields }
  closedByPullRequestsReferences(first: 5, includeClosedPrs: true) {
    totalCount
    nodes { number title url state repository { nameWithOwner } }
  }
}
${REPO_FIELDS}`;

const searchQuery = (name: string, fragment: string, definitions: string) => `
query ${name}($search: String!, $first: Int!, $after: String) {
  search(type: ISSUE, query: $search, first: $first, after: $after) {
    issueCount
    pageInfo { hasNextPage endCursor }
    nodes { ...${fragment} }
  }
}
${definitions}`;

const DISCOVERED_FIELDS = (type: "PullRequest" | "Issue") => `
fragment DiscoveredFields on ${type} {
  id
  state
  updatedAt
  ${type === "PullRequest" ? "number title url mergedAt" : ""}
  author { ... on User { databaseId } }
  repository { ...RepoFields }
}
${REPO_FIELDS}`;

export const DISCOVER_PULLS_QUERY = searchQuery("DiscoverPulls", "DiscoveredFields", DISCOVERED_FIELDS("PullRequest"));
export const DISCOVER_ISSUES_QUERY = searchQuery("DiscoverIssues", "DiscoveredFields", DISCOVERED_FIELDS("Issue"));

export const HISTORY_COUNTS_QUERY = `
query HistoryCounts($pulls: String!, $issues: String!, $olderPulls: String!, $olderIssues: String!) {
  pulls: search(type: ISSUE, query: $pulls, first: 1) { issueCount }
  issues: search(type: ISSUE, query: $issues, first: 1) { issueCount }
  olderPulls: search(type: ISSUE, query: $olderPulls, first: 1) { issueCount }
  olderIssues: search(type: ISSUE, query: $olderIssues, first: 1) { issueCount }
}`;

export const VIEWER_QUERY = `
query Viewer {
  viewer { databaseId login name avatarUrl }
}`;

export const COUNTS_QUERY = `
query Counts($openPulls: String!, $closedPulls: String!, $issues: String!, $openIssues: String!) {
  openPulls: search(type: ISSUE, query: $openPulls, first: 1) { issueCount }
  closedPulls: search(type: ISSUE, query: $closedPulls, first: 1) { issueCount }
  issues: search(type: ISSUE, query: $issues, first: 1) { issueCount }
  openIssues: search(type: ISSUE, query: $openIssues, first: 1) { issueCount }
}`;

export const OPEN_PULL_REQUESTS_QUERY = searchQuery("OpenPullRequests", "OpenPullRequestFields", OPEN_PULL_REQUEST_FIELDS);
export const PULL_REQUESTS_QUERY = searchQuery("PullRequests", "PullRequestFields", PULL_REQUEST_FIELDS);
export const ISSUES_QUERY = searchQuery("Issues", "IssueFields", ISSUE_FIELDS);

export const PULL_REQUESTS_BY_ID_QUERY = `
query PullRequestsById($ids: [ID!]!) {
  nodes(ids: $ids) { ...OpenPullRequestFields }
}
${OPEN_PULL_REQUEST_FIELDS}`;

export const ISSUES_BY_ID_QUERY = `
query IssuesById($ids: [ID!]!) {
  nodes(ids: $ids) { ...IssueFields }
}
${ISSUE_FIELDS}`;

export const REPOS_BY_ID_QUERY = `
query ReposById($ids: [ID!]!) {
  nodes(ids: $ids) { ...RepoFields }
}
${REPO_FIELDS}`;
