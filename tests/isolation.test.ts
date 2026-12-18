import { count, eq } from "drizzle-orm";
import { beforeEach, expect, it } from "vitest";
import { chooseRepos, createUser, type TestUser } from "./support/db";
import { FakeGitHub, makeIssue, makePull, makeRepo } from "./support/fake-github";
import { getDb } from "@/db/client";
import { githubTokens, issues, pullRequests, repos, syncStates, users } from "@/db/schema";
import { getUserData } from "@/lib/data";
import { saveRepoSelection } from "@/lib/data/selection";
import { acquireLease } from "@/lib/sync/lease";
import { runSync } from "@/lib/sync/run";

const db = getDb();
let alice: TestUser;
let bob: TestUser;

/** Both users share the repo and the GitHub ids of its items; each also has a repo of their own. */
async function seed(user: TestUser) {
  const github = new FakeGitHub(user);
  const shared = makeRepo("shared/app");
  const own = makeRepo(`${user.login}/own`);
  github.repos = [shared, own];
  github.pulls = [
    makePull(shared, 1, { title: `${user.login} shared pull` }),
    makePull(own, 2, { title: `${user.login} own pull` }),
    makePull(own, 3, { title: `${user.login} merged pull`, state: "MERGED", mergedAt: "2026-02-01T00:00:00Z" }),
  ];
  github.issues = [makeIssue(shared, 1, { title: `${user.login} shared issue` }), makeIssue(own, 4, { title: `${user.login} own issue` })];
  await chooseRepos(user.id, github.repos);
  const run = await acquireLease(db, user.id, "manual");
  await runSync(db, run!, { fetch: github.fetch });
}

async function countRows(user: TestUser) {
  const tables = [repos, pullRequests, issues, syncStates, githubTokens];
  const totals = await Promise.all(tables.map((table) => db.select({ n: count() }).from(table).where(eq(table.userId, user.id))));
  const [account] = await db.select({ n: count() }).from(users).where(eq(users.id, user.id));
  return [account?.n, ...totals.map(([row]) => row?.n)];
}

beforeEach(async () => {
  alice = await createUser();
  bob = await createUser();
  await seed(alice);
  await seed(bob);
});

it("only ever returns the caller's rows", async () => {
  for (const [user, other] of [[alice, bob], [bob, alice]] as const) {
    const data = getUserData(user.id, db);
    const list = { sort: "updated-desc", page: 1 } as const;
    const open = await data.listOpenPullRequests();
    const pulls = await data.listPullRequests({ ...list, state: "OPEN" });
    const foundPulls = await data.listPullRequests({ ...list, state: "OPEN", search: other.login });
    const foundIssues = await data.listIssues({ ...list, state: "OPEN", repo: `${other.login}/own` });
    const issueList = await data.listIssues({ ...list, state: "OPEN" });
    const activeRepos = await data.listActiveRepos(10);
    const contributed = await data.listContributedRepos();
    const palette = await data.listPaletteEntries();
    const shared = await data.getRepository("shared/app");
    const merges = await data.listRecentlyMerged(10);

    expect(await data.getRepository(`${other.login}/own`)).toBeNull();
    expect([shared?.openPullRequests.length, shared?.openIssues.length, merges.length]).toEqual([1, 1, 1]);
    expect(pulls.topRepos).toHaveLength(2);
    expect(open).toHaveLength(2);
    expect(pulls.counts).toEqual({ OPEN: 2, MERGED: 1, CLOSED: 0 });
    expect(issueList.counts).toEqual({ OPEN: 2, CLOSED: 0 });
    expect(activeRepos.map(({ pullRequests: totals }) => totals.open)).toEqual([1, 1]);
    expect(contributed).toHaveLength(2);
    expect(await data.listRepoNames()).toHaveLength(2);
    expect(palette).toHaveLength(7);
    expect([foundPulls.items, foundIssues.items, foundPulls.counts.OPEN, foundIssues.counts.OPEN]).toEqual([[], [], 0, 0]);
    expect(JSON.stringify([shared, merges, open, pulls, issueList, activeRepos, contributed, palette, await data.listRepoNames()])).not.toContain(other.login);
  }
});

it("can't choose or drop another user's repos", async () => {
  await saveRepoSelection(db, alice.id, ["R_shared/app", `R_${bob.login}/own`]);
  const chosen = async (user: TestUser) =>
    (await getUserData(user.id, db).listContributedRepos()).filter(({ isSelected }) => isSelected).map(({ id }) => id).sort();
  expect(await chosen(alice)).toEqual(["R_shared/app"]);
  expect(await chosen(bob)).toEqual(["R_shared/app", `R_${bob.login}/own`].sort());
});

it("keeps sync status apart", async () => {
  await acquireLease(db, alice.id, "manual");
  expect((await getUserData(alice.id, db).getSyncStatus()).status).toBe("running");
  expect((await getUserData(bob.id, db).getSyncStatus()).status).toBe("idle");
  await saveRepoSelection(db, bob.id, []);
  expect(await getUserData(bob.id, db).getSyncStatus()).toMatchObject({ selectedRepos: 0, pendingRepos: 0 });
  expect(await getUserData(alice.id, db).getSyncStatus()).toMatchObject({ selectedRepos: 2 });
});

it("deletes one user's rows from every table, and none of the other's", async () => {
  expect(await countRows(alice)).toEqual([1, 2, 3, 2, 1, 1]);
  await db.delete(users).where(eq(users.id, alice.id));
  expect(await countRows(alice)).toEqual([0, 0, 0, 0, 0, 0]);
  expect(await countRows(bob)).toEqual([1, 2, 3, 2, 1, 1]);
});

it("can't point one user's item at another user's repo", async () => {
  const [row] = await db.select().from(pullRequests).where(eq(pullRequests.userId, alice.id)).limit(1);
  await expect(db.insert(pullRequests).values({ ...row!, githubId: "PR_x", repoGithubId: `R_${bob.login}/own` })).rejects.toThrow();
});
