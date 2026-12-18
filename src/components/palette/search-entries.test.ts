import { describe, expect, it } from "vitest";
import type { PaletteEntry } from "@/types/domain";
import { indexEntries, MAX_RECENT, MAX_RESULTS, searchEntries } from "./search-entries";

const pull = (repo: string, number: number, title: string): PaletteEntry => ({
  type: "pull",
  id: `pull-${repo}-${number}`,
  repo,
  number,
  title,
  url: `https://github.com/${repo}/pull/${number}`,
  state: "OPEN",
  isDraft: false,
});

const issue = (repo: string, number: number, title: string): PaletteEntry => ({
  type: "issue",
  id: `issue-${repo}-${number}`,
  repo,
  number,
  title,
  url: `https://github.com/${repo}/issues/${number}`,
  state: "OPEN",
  stateReason: null,
});

const repo = (name: string): PaletteEntry => ({ type: "repo", id: `repo-${name}`, repo: name, url: `https://github.com/${name}` });

const index = indexEntries([
  pull("acme/web", 1234, "Prefix the router cache"),
  pull("acme/web", 123, "Fix flaky login test"),
  issue("tools/cli", 7, "Login fails behind a proxy"),
  pull("tools/cli", 4123, "Bump version to 123"),
  repo("acme/web"),
  repo("tools/cli"),
  repo("solo/notes"),
  issue("solo/notes", 1, "Typo in C++ chapter (draft)"),
]);

const ids = (query: string) => searchEntries(index, query).items.map(({ entry }) => entry.id);

describe("searchEntries", () => {
  it("needs every word, in any order and case, across title and repo", () => {
    expect(ids("LOGIN acme")).toEqual(["pull-acme/web-123"]);
    expect(ids("login nothing")).toEqual([]);
  });

  it("puts the exact number first, then partial ones", () => {
    expect(ids("#123")).toEqual(["pull-acme/web-123", "pull-acme/web-1234"]);
    expect(ids("123")[0]).toBe("pull-acme/web-123");
    expect(ids("acme/web#123")[0]).toBe("pull-acme/web-123");
  });

  it("ranks whole words above word starts and fragments", () => {
    expect(ids("fix")).toEqual(["pull-acme/web-123", "pull-acme/web-1234"]);
  });

  it("puts a repo above its items when its name is typed", () => {
    expect(ids("web")[0]).toBe("repo-acme/web");
    expect(ids("tools/cli")[0]).toBe("repo-tools/cli");
  });

  it("treats special characters as plain text", () => {
    expect(ids("c++")).toEqual(["issue-solo/notes-1"]);
    expect(ids("(draft)")).toEqual(["issue-solo/notes-1"]);
    expect(ids(".*")).toEqual([]);
  });

  it("shows recent entries for an empty query", () => {
    const many = indexEntries(Array.from({ length: 30 }, (_, n) => pull("a/b", n + 1, "x")));
    const { items } = searchEntries(many, "   ");
    expect(items).toHaveLength(MAX_RECENT);
    expect(items[0]).toBe(many[0]);
  });

  it("caps the results, counts them all, and keeps recent ones first on ties", () => {
    const many = indexEntries(Array.from({ length: 5000 }, (_, n) => pull("a/b", n + 1, "Same title")));
    const { items, total } = searchEntries(many, "same title");
    expect(total).toBe(5000);
    expect(items).toEqual(many.slice(0, MAX_RESULTS));
  });
});

describe("indexEntries", () => {
  it("links items to GitHub and repos to their page in gitrack", () => {
    const hrefs = Object.fromEntries(index.map(({ entry, href }) => [entry.id, href]));
    expect(hrefs["pull-acme/web-123"]).toBe("https://github.com/acme/web/pull/123");
    expect(hrefs["repo-acme/web"]).toBe("/repositories/acme/web");
    expect(hrefs["repo-tools/cli"]).toBe("/repositories/tools/cli");
    expect(hrefs["repo-solo/notes"]).toBe("/repositories/solo/notes");
  });
});
