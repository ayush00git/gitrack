import { expect, it } from "vitest";
import { filterRepos } from "./filter-repos";
import type { ContributedRepo } from "@/types/domain";

const repo = (name: string, open: number, merged: number): ContributedRepo => ({
  id: name,
  repo: { nameWithOwner: name, url: "", isArchived: false, isUnavailable: false },
  ownerAvatarUrl: "",
  isSelected: false,
  pullRequests: { open, merged, closed: 0 },
  issues: { open: 0, closed: 0 },
  lastContributionAt: null,
});
const repos = [repo("acme/web", 1, 0), repo("Zed/app", 3, 0), repo("acme/app", 0, 9)];
const names = (...args: [string, Parameters<typeof filterRepos>[2]]) =>
  filterRepos(repos, ...args).map(({ id }) => id);

it("finds repos by every word of the search", () => {
  expect(names("ACME", "recent")).toEqual(["acme/web", "acme/app"]);
  expect(names("app acme", "recent")).toEqual(["acme/app"]);
  expect(names("nope", "recent")).toEqual([]);
});

it("sorts without changing the original", () => {
  expect(names("", "open")).toEqual(["Zed/app", "acme/web", "acme/app"]);
  expect(names("", "most")).toEqual(["acme/app", "Zed/app", "acme/web"]);
  expect(names("", "name")).toEqual(["acme/app", "acme/web", "Zed/app"]);
  expect(names("", "recent")).toEqual(["acme/web", "Zed/app", "acme/app"]);
});
