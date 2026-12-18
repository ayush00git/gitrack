import { expect, it } from "vitest";
import { repoPath } from "./repo-path";

it("opens a repo's issues only when it has no pull requests", () => {
  expect(repoPath("o/r", { hasPullRequests: true, hasIssues: true })).toBe("/pulls?repo=o/r");
  expect(repoPath("o/r", { hasPullRequests: false, hasIssues: true })).toBe("/issues?repo=o/r");
  expect(repoPath("o/r", { hasPullRequests: false, hasIssues: false })).toBe("/pulls?repo=o/r");
});
