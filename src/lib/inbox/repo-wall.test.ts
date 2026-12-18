import { expect, it } from "vitest";
import type { OpenPullRequest, RepositorySummary } from "@/types/domain";
import { buildRepoWall, filterWall } from "./repo-wall";

const repoRef = (name: string) => ({ nameWithOwner: name, url: "", isArchived: false, isUnavailable: false });

const repo = (name: string, merged = 0): RepositorySummary => ({
  id: name,
  repo: repoRef(name),
  ownerAvatarUrl: "",
  pullRequests: { open: 0, merged, closed: 0 },
  issues: { open: 0, closed: 0 },
  lastActivityAt: "2026-01-01T00:00:00Z",
});

const pull = (id: string, repoName: string, day: number, overrides: Partial<OpenPullRequest> = {}): OpenPullRequest => ({
  id,
  repo: repoRef(repoName),
  number: 1,
  title: id,
  url: "",
  state: "OPEN",
  isDraft: false,
  createdAt: "2026-01-01T00:00:00Z",
  updatedAt: `2026-01-0${day}T00:00:00Z`,
  closedAt: null,
  mergedAt: null,
  isUnavailable: false,
  reviewState: "none",
  checks: null,
  linkedIssues: [],
  linkedIssuesCount: 0,
  mergeable: "MERGEABLE",
  changesRequestedBy: null,
  changesRequestedAt: null,
  ownActivityAt: null,
  otherActivity: null,
  ...overrides,
});

const wall = buildRepoWall({
  repos: [repo("a/one", 2), repo("b/two", 3), repo("c/quiet", 4)],
  pullRequests: [
    pull("waiting-new", "a/one", 5),
    pull("conflict-old", "a/one", 1, { mergeable: "CONFLICTING" }),
    pull("conflict-new", "a/one", 2, { mergeable: "CONFLICTING" }),
    pull("draft", "b/two", 3, { isDraft: true }),
  ],
});
const ids = (cards: typeof wall.active) =>
  cards.map(({ summary, items }) => [summary.id, items.map(({ pullRequest }) => pullRequest.id)]);

it("puts PRs in their repos, with those that need the user first", () => {
  expect(ids(wall.active)).toEqual([
    ["a/one", ["conflict-new", "conflict-old", "waiting-new"]],
    ["b/two", ["draft"]],
  ]);
  expect(wall.quiet.map(({ id }) => id)).toEqual(["c/quiet"]);
  expect(wall.totals).toEqual({ needs_you: 2, waiting: 1, draft: 1, merged: 9 });
});

it("filters to one group, without repos that have none of it", () => {
  expect(ids(filterWall(wall.active, "waiting"))).toEqual([["a/one", ["waiting-new"]]]);
  expect(filterWall(wall.active, null)).toEqual(wall.active);
});
