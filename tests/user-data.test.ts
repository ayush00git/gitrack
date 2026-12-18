import { beforeEach, describe, expect, it } from "vitest";
import { createUser, type TestUser } from "./support/db";
import { getDb } from "@/db/client";
import { issues, pullRequests, repos } from "@/db/schema";
import { getUserData } from "@/lib/data";
import type { UserData } from "@/lib/data/types";
import type { ItemSort, RepoSort } from "@/types/domain";

const db = getDb();
let user: TestUser;
let data: UserData;

const day = (n: number) => new Date(Date.UTC(2026, 0, n));

async function addRepo(name: string, overrides: Partial<typeof repos.$inferInsert> = {}) {
  await db.insert(repos).values({ userId: user.id, githubId: name, nameWithOwner: name, url: `https://github.com/${name}`, ...overrides });
}

async function addPull(repo: string, number: number, overrides: Partial<typeof pullRequests.$inferInsert> = {}) {
  await db.insert(pullRequests).values({
    userId: user.id, githubId: `${repo}#${number}`, repoGithubId: repo, number, title: `Pull ${number}`, url: "https://github.com",
    state: "OPEN", isDraft: false, createdAt: day(1), updatedAt: day(1), ...overrides,
  });
}

async function addIssue(repo: string, number: number, overrides: Partial<typeof issues.$inferInsert> = {}) {
  await db.insert(issues).values({
    userId: user.id, githubId: `${repo}!${number}`, repoGithubId: repo, number, title: `Issue ${number}`, url: "https://github.com",
    state: "OPEN", createdAt: day(1), updatedAt: day(1), ...overrides,
  });
}

beforeEach(async () => {
  user = await createUser();
  data = getUserData(user.id, db);
});

const search = async (text: string) =>
  (await data.listPullRequests({ state: "OPEN", search: text, sort: "created-asc", page: 1 })).items.map(({ number }) => number).sort((a, b) => a - b);

describe("lists of PRs and issues", () => {
  it("searches titles, repo names and numbers", async () => {
    await addRepo("acme/Widgets");
    await addRepo("other/tool");
    await addPull("acme/Widgets", 12, { title: "Fix login" });
    await addPull("other/tool", 7, { title: "Bump to 12" });
    expect(await search("LOGIN")).toEqual([12]);
    expect(await search("widgets")).toEqual([12]);
    expect(await search("#12")).toEqual([12]);
    expect(await search("12")).toEqual([7, 12]);
    expect(await search("  ")).toEqual([7, 12]);
    expect(await search("99999999999999999999")).toEqual([]);
  });

  it("takes wildcards literally", async () => {
    await addRepo("acme/app");
    await addPull("acme/app", 1, { title: "100% done" });
    await addPull("acme/app", 2, { title: "snake_case" });
    await addPull("acme/app", 3, { title: "back\\slash" });
    await addPull("acme/app", 4, { title: "plain" });
    expect(await search("%")).toEqual([1]);
    expect(await search("_")).toEqual([2]);
    expect(await search("\\")).toEqual([3]);
  });

  it("filters by repo, and counts every state of what matches", async () => {
    await addRepo("acme/app");
    await addRepo("acme/app-two");
    await addPull("acme/app", 1);
    await addPull("acme/app", 2, { state: "MERGED" });
    await addPull("acme/app", 3, { state: "CLOSED", title: "Other" });
    await addPull("acme/app-two", 4);
    const list = await data.listPullRequests({ state: "OPEN", repo: "ACME/App", sort: "updated-desc", page: 1 });
    expect(list.items.map(({ number }) => number)).toEqual([1]);
    expect(list.counts).toEqual({ OPEN: 1, MERGED: 1, CLOSED: 1 });
    expect((await data.listPullRequests({ state: "OPEN", search: "pull", sort: "updated-desc", page: 1 })).counts).toEqual({ OPEN: 2, MERGED: 1, CLOSED: 0 });

    await addIssue("acme/app", 5);
    await addIssue("acme/app", 6, { state: "CLOSED", stateReason: "COMPLETED" });
    const closed = await data.listIssues({ state: "CLOSED", sort: "updated-desc", page: 1 });
    expect(closed).toMatchObject({ total: 1, counts: { OPEN: 1, CLOSED: 1 }, items: [{ number: 6, stateReason: "COMPLETED" }] });
  });

  it("sorts each way", async () => {
    await addRepo("acme/app");
    await addPull("acme/app", 1, { createdAt: day(1), updatedAt: day(9) });
    await addPull("acme/app", 2, { createdAt: day(2), updatedAt: day(8) });
    const order = async (sort: ItemSort) => (await data.listPullRequests({ state: "OPEN", sort, page: 1 })).items.map(({ number }) => number);
    expect(await order("updated-desc")).toEqual([1, 2]);
    expect(await order("updated-asc")).toEqual([2, 1]);
    expect(await order("created-desc")).toEqual([2, 1]);
    expect(await order("created-asc")).toEqual([1, 2]);
  });

  it("pages through equal dates without repeats or gaps", async () => {
    await addRepo("acme/app");
    for (let number = 1; number <= 30; number++) await addPull("acme/app", number);
    const pages = await Promise.all([1, 2, 3].map((page) => data.listPullRequests({ state: "OPEN", sort: "updated-desc", page })));
    expect(pages.map(({ items }) => items.length)).toEqual([25, 5, 0]);
    expect(new Set(pages.flatMap(({ items }) => items.map(({ id }) => id))).size).toBe(30);
    expect(pages[1]).toMatchObject({ page: 2, pageSize: 25, total: 30 });
  });
});

describe("open PRs for the inbox", () => {
  it("leaves out archived repos and whatever GitHub no longer returns", async () => {
    await addRepo("acme/app");
    await addRepo("acme/archived", { isArchived: true });
    await addRepo("acme/gone", { unavailableAt: day(2) });
    await addPull("acme/app", 1, { updatedAt: day(1) });
    await addPull("acme/app", 2, { updatedAt: day(3) });
    await addPull("acme/app", 3, { unavailableAt: day(2) });
    await addPull("acme/app", 4, { state: "MERGED" });
    await addPull("acme/archived", 5);
    await addPull("acme/gone", 6);
    expect((await data.listOpenPullRequests()).map(({ number }) => number)).toEqual([2, 1]);

    const { items } = await data.listPullRequests({ state: "OPEN", sort: "created-asc", page: 1 });
    const flags = items.map(({ number, isUnavailable, repo }) => [number, isUnavailable, repo.isArchived]).sort();
    expect(flags).toEqual([[1, false, false], [2, false, false], [3, true, false], [5, false, true], [6, true, false]]);
  });

  it("returns the fields the inbox rules need", async () => {
    await addRepo("acme/app");
    await addPull("acme/app", 1, {
      reviewState: "changes_requested", mergeable: "CONFLICTING", checksState: "FAILURE", checksFailed: 1, checksTotal: 3,
      changesRequestedBy: "ann", changesRequestedAt: day(2), ownActivityAt: day(1),
      otherActivityAt: day(3), otherActivityBy: "ci", otherActivityIsBot: true, otherActivityKind: "comment",
    });
    expect(await data.listOpenPullRequests()).toMatchObject([
      {
        mergeable: "CONFLICTING",
        checks: { state: "FAILURE", failed: 1, total: 3 },
        changesRequestedAt: day(2).toISOString(),
        ownActivityAt: day(1).toISOString(),
        otherActivity: { at: day(3).toISOString(), by: "ci", isBot: true, kind: "comment" },
      },
    ]);
  });
});

describe("repositories", () => {
  beforeEach(async () => {
    await addRepo("acme/Beta");
    await addRepo("acme/alpha");
    await addRepo("acme/empty");
    await addPull("acme/Beta", 1, { updatedAt: day(5) });
    await addPull("acme/Beta", 2, { state: "MERGED" });
    await addIssue("acme/alpha", 3, { updatedAt: day(9) });
    await addIssue("acme/alpha", 4);
    await addIssue("acme/alpha", 5, { state: "CLOSED" });
  });

  it("adds up PRs and issues separately, and leaves out repos without any", async () => {
    const list = await data.listRepositories({ sort: "name-asc", page: 1 });
    expect(list.total).toBe(2);
    expect(list.items).toMatchObject([
      { repo: { nameWithOwner: "acme/alpha" }, pullRequests: { open: 0, merged: 0, closed: 0 }, issues: { open: 2, closed: 1 }, lastActivityAt: day(9).toISOString() },
      { repo: { nameWithOwner: "acme/Beta" }, pullRequests: { open: 1, merged: 1, closed: 0 }, issues: { open: 0, closed: 0 }, lastActivityAt: day(5).toISOString() },
    ]);
  });

  it("sorts and searches", async () => {
    const names = async (sort: RepoSort, text?: string) =>
      (await data.listRepositories({ sort, search: text, page: 1 })).items.map(({ repo }) => repo.nameWithOwner);
    expect(await names("activity-desc")).toEqual(["acme/alpha", "acme/Beta"]);
    expect(await names("open-desc")).toEqual(["acme/alpha", "acme/Beta"]);
    expect(await names("merged-desc")).toEqual(["acme/Beta", "acme/alpha"]);
    expect(await names("name-asc", "BET")).toEqual(["acme/Beta"]);
    expect(await names("name-asc", "%")).toEqual([]);
  });

  it("lists repo names and palette entries", async () => {
    expect(await data.listRepoNames()).toEqual(["acme/alpha", "acme/Beta"]);
    const entries = await data.listPaletteEntries();
    expect(entries).toHaveLength(7);
    expect(entries.slice(0, 2).map(({ type, repo }) => `${type} ${repo}`).sort()).toEqual(["issue acme/alpha", "repo acme/alpha"]);
    // Like on the repositories page, a repo without items is left out.
    expect(entries.some(({ repo }) => repo === "acme/empty")).toBe(false);
  });
});

it("reports a user who never synced", async () => {
  expect(await data.getSyncStatus()).toMatchObject({ status: "idle", isFirstImport: true, lastSyncedAt: null, error: null });
});

describe("repositories on their own", () => {
  it("returns everything of one repo, whatever the case of its name", async () => {
    await addRepo("acme/App");
    await addRepo("acme/other");
    await addPull("acme/App", 1);
    for (let number = 2; number < 14; number++) await addPull("acme/App", number, { state: "MERGED", updatedAt: day(number) });
    await addIssue("acme/App", 20, { updatedAt: day(25) });
    await addIssue("acme/App", 21, { state: "CLOSED" });
    await addPull("acme/other", 99);

    const found = await data.getRepository("ACME/app");
    expect(found?.summary).toMatchObject({
      pullRequests: { open: 1, merged: 12, closed: 0 },
      issues: { open: 1, closed: 1 },
      lastActivityAt: day(25).toISOString(),
    });
    expect(found?.openPullRequests.map(({ number }) => number)).toEqual([1]);
    expect(found?.finishedPullRequests.map(({ number }) => number)).toEqual([13, 12, 11, 10, 9, 8, 7, 6]);
    expect([found?.openIssues.length, found?.closedIssues.length]).toEqual([1, 1]);
  });

  it("returns null for a repo without items, an unknown one, and someone else's", async () => {
    await addRepo("acme/empty");
    await addRepo("acme/app");
    await addPull("acme/app", 1);
    const stranger = getUserData((await createUser()).id, db);
    expect(await data.getRepository("acme/empty")).toBeNull();
    expect(await data.getRepository("acme/nope")).toBeNull();
    expect(await stranger.getRepository("acme/app")).toBeNull();
  });

  it("counts top repos for the state and search, whatever repo is chosen", async () => {
    await addRepo("a/one");
    await addRepo("b/two");
    await addPull("a/one", 1, { title: "fix" });
    await addPull("b/two", 2, { title: "fix" });
    await addPull("b/two", 3);
    await addPull("b/two", 4, { state: "MERGED" });
    const query = { state: "OPEN", sort: "updated-desc", page: 1 } as const;
    const all = [{ name: "b/two", count: 2 }, { name: "a/one", count: 1 }];
    expect((await data.listPullRequests(query)).topRepos).toEqual(all);
    expect((await data.listPullRequests({ ...query, repo: "a/one" })).topRepos).toEqual(all);
    expect((await data.listPullRequests({ ...query, search: "fix" })).topRepos).toEqual([
      { name: "a/one", count: 1 },
      { name: "b/two", count: 1 },
    ]);
  });

  it("lists the latest merges first", async () => {
    await addRepo("acme/app");
    await addPull("acme/app", 1, { state: "MERGED", mergedAt: day(3), updatedAt: day(9) });
    await addPull("acme/app", 2, { state: "MERGED", mergedAt: day(5) });
    await addPull("acme/app", 3, { state: "CLOSED", closedAt: day(6) });
    expect((await data.listRecentlyMerged(5)).map(({ number }) => number)).toEqual([2, 1]);
    expect(await data.listRecentlyMerged(1)).toHaveLength(1);
  });
});
