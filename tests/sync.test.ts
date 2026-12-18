import { eq, sql } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { chooseRepos, createUser, type TestUser } from "./support/db";
import { FakeGitHub, json, makeIssue, makePull, makeRepo } from "./support/fake-github";
import { getDb } from "@/db/client";
import { issues, pullRequests, repos, syncStates, users } from "@/db/schema";
import { getUserData } from "@/lib/data";
import { saveTokens } from "@/lib/github/tokens";
import { saveRepoSelection } from "@/lib/data/selection";
import { acquireLease, LeaseLostError, writeWithLease, type SyncReason, type SyncRun } from "@/lib/sync/lease";
import { runSync } from "@/lib/sync/run";

const db = getDb();
let user: TestUser;
let github: FakeGitHub;

const app = makeRepo("acme/app");
const lib = makeRepo("acme/lib");
const merged = { state: "MERGED", closedAt: "2026-02-01T00:00:00Z", mergedAt: "2026-02-01T00:00:00Z" } as const;

beforeEach(async () => {
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  user = await createUser();
  github = new FakeGitHub(user);
  github.repos = [app, lib];
});

async function acquire(): Promise<SyncRun> {
  await chooseRepos(user.id, github.repos);
  const run = await acquireLease(db, user.id, "manual");
  if (!run) throw new Error("The sync didn't start.");
  return run;
}

async function sync() {
  await runSync(db, await acquire(), { fetch: github.fetch, sleep: async () => undefined });
  return getUserData(user.id, db).getSyncStatus();
}

const pulls = () => db.select().from(pullRequests).where(eq(pullRequests.userId, user.id)).orderBy(pullRequests.githubId);
const issueRows = () => db.select().from(issues).where(eq(issues.userId, user.id)).orderBy(issues.githubId);
const repoRows = () => db.select().from(repos).where(eq(repos.userId, user.id)).orderBy(repos.githubId);
const state = async () => (await db.select().from(syncStates).where(eq(syncStates.userId, user.id)))[0];
const ageHeartbeat = () =>
  db.update(syncStates).set({ heartbeatAt: sql`now() - interval '3 minutes'` }).where(eq(syncStates.userId, user.id));

describe("first import", () => {
  it("stores every PR, issue and repo, with progress", async () => {
    github.pulls = [makePull(app, 1), makePull(app, 2, merged), makePull(lib, 3, { state: "CLOSED" })];
    github.issues = [makeIssue(app, 4), makeIssue(lib, 5, { state: "CLOSED", stateReason: "NOT_PLANNED" })];
    const status = await sync();

    expect((await pulls()).map(({ number, state }) => [number, state])).toEqual([[1, "OPEN"], [2, "MERGED"], [3, "CLOSED"]]);
    expect((await issueRows()).map(({ number, stateReason }) => [number, stateReason])).toEqual([[4, null], [5, "NOT_PLANNED"]]);
    expect((await repoRows()).map(({ nameWithOwner }) => nameWithOwner)).toEqual(["acme/app", "acme/lib"]);
    expect(status).toMatchObject({ status: "idle", pendingRepos: 0, progress: { done: 5, total: 5 }, error: null, warnings: [] });
  });

  it("shows progress and a running status halfway through", async () => {
    github.issues = [makeIssue(app, 1)];
    github.pulls = [makePull(app, 2)];
    const seen: unknown[] = [];
    github.intercept = async ({ operation }) => {
      if (operation === "IssuesById") seen.push(await getUserData(user.id, db).getSyncStatus());
    };
    // An open issue that GitHub no longer counts is looked up after everything else.
    await acquire();
    await db.insert(issues).values({
      userId: user.id, githubId: "I_gone", repoGithubId: app.id, number: 9, title: "Gone", url: "u", state: "OPEN",
      createdAt: new Date(), updatedAt: new Date(),
    });
    await db.update(syncStates).set({ status: "idle" }).where(eq(syncStates.userId, user.id));
    await sync();
    expect(seen).toMatchObject([{ status: "running", phase: "fetching", progress: { done: 2, total: 2 } }]);
  });

  it("has the most recent items of every kind after the first page of each", async () => {
    const dated = (index: number) => ({ updatedAt: new Date(Date.UTC(2026, 0, index)).toISOString() });
    const numbers = Array.from({ length: 70 }, (_, index) => index + 1);
    github.pulls = [
      ...numbers.slice(0, 30).map((number) => makePull(app, number, dated(number))),
      ...numbers.map((number) => makePull(lib, number, { ...merged, ...dated(number) })),
    ];
    github.issues = numbers.map((number) => makeIssue(app, number, dated(number)));
    // Hold back every second page until the first ones are stored.
    let seen: number[][] | undefined;
    github.intercept = async ({ variables }) => {
      if (!variables.after) return;
      await vi.waitFor(async () => expect((await state())!.progressDone).toBeGreaterThanOrEqual(8 + 25 + 25));
      seen ??= [
        (await pulls()).filter((row) => row.state === "OPEN").map(({ number }) => number),
        (await pulls()).filter((row) => row.state === "MERGED").map(({ number }) => number),
        (await issueRows()).map(({ number }) => number),
      ];
    };
    await sync();
    const newest = (of: number, count: number) => numbers.slice(of - count, of);
    expect(seen!.map((list) => list.sort((a, b) => a - b))).toEqual([newest(30, 8), newest(70, 25), newest(70, 25)]);
    expect(await pulls()).toHaveLength(100);
    expect(await issueRows()).toHaveLength(70);
  });

  it("follows cursors through every page", async () => {
    github.pulls = Array.from({ length: 45 }, (_, index) => makePull(app, index + 1));
    await sync();
    expect(await pulls()).toHaveLength(45);
    expect(github.searches("OpenPullRequests")).toHaveLength(3);
  });

  it("splits a search with more than 1,000 results by creation date", async () => {
    const start = Date.parse("2020-01-01T00:00:00Z");
    github.pulls = Array.from({ length: 1_203 }, (_, index) =>
      // 1,100 of them on a single day, so days aren't fine enough.
      makePull(app, index + 1, { ...merged, createdAt: new Date(start + (index < 1_100 ? index * 60_000 : index * 86_400_000)).toISOString() }),
    );
    const status = await sync();
    expect(await pulls()).toHaveLength(1_203);
    expect(status.warnings).toEqual([]);
    expect(github.searches("PullRequests").some((search) => search.includes("created:"))).toBe(true);
  });

  it("warns about results that can't be reached", async () => {
    github.issues = Array.from({ length: 1_002 }, (_, index) => makeIssue(app, index + 1));
    const status = await sync();
    expect(await issueRows()).toHaveLength(1_000);
    expect(status.warnings).toEqual([{ code: "partial_data", count: 2 }]);
  });

  it("uses the login the account has now", async () => {
    Object.assign(github.user, { login: "renamed" });
    github.pulls = [makePull(app, 1)];
    await sync();
    expect(await pulls()).toHaveLength(1);
    expect(await db.select({ login: users.login }).from(users).where(eq(users.id, user.id))).toEqual([{ login: "renamed" }]);
  });
});

describe("choosing repos", () => {
  const ago = (days: number) => ({ updatedAt: new Date(Date.now() - days * 86_400_000).toISOString() });
  const data = () => getUserData(user.id, db);
  const run = async (reason: SyncReason) => {
    await runSync(db, (await acquireLease(db, user.id, reason))!, { fetch: github.fetch, sleep: async () => undefined });
    return data().getSyncStatus();
  };
  const numbers = async () => [...(await pulls()), ...(await issueRows())].map(({ number }) => number).sort((a, b) => a - b);

  beforeEach(() => {
    github.pulls = [makePull(app, 1, ago(1)), makePull(app, 2, { ...merged, ...ago(2) }), makePull(lib, 3, ago(3))];
    github.issues = [makeIssue(app, 4, ago(4)), makeIssue(lib, 5, { state: "CLOSED", ...ago(5) })];
  });

  it("first lists every repo with its counts, and fetches nothing else", async () => {
    const status = await run("stale");
    expect(status).toMatchObject({ status: "idle", selectedRepos: 0, pendingRepos: 0, lastSyncedAt: null });
    expect(status.discoveredAt).not.toBeNull();
    expect(await data().listContributedRepos()).toMatchObject([
      { id: app.id, isSelected: false, pullRequests: { open: 1, merged: 1, closed: 0 }, issues: { open: 1, closed: 0 } },
      { id: lib.id, isSelected: false, pullRequests: { open: 1, merged: 0, closed: 0 }, issues: { open: 0, closed: 1 } },
    ]);
    expect(await numbers()).toEqual([]);
  });

  it("doesn't list a repo for items that someone else opened", async () => {
    github.foreignIds = new Set([...github.pulls, ...github.issues].filter(({ repository }) => repository.id === lib.id).map(({ id }) => id));
    await run("stale");
    expect((await data().listContributedRepos()).map(({ id }) => id)).toEqual([app.id]);
  });

  it("fetches and shows only the chosen repos", async () => {
    await run("stale");
    await saveRepoSelection(db, user.id, [app.id]);
    expect(await data().getSyncStatus()).toMatchObject({ selectedRepos: 1, pendingRepos: 1 });
    expect(await run("stale")).toMatchObject({ pendingRepos: 0, progress: { done: 3, total: 3 } });
    expect(await numbers()).toEqual([1, 2, 4]);
    expect(github.searches("OpenPullRequests").every((search) => search.includes("repo:acme/app") && !search.includes("acme/lib"))).toBe(true);
    expect(await data().listRepoNames()).toEqual(["acme/app"]);
  });

  it("hides a dropped repo, and catches up when it is chosen again", async () => {
    await run("stale");
    await saveRepoSelection(db, user.id, [app.id, lib.id]);
    await run("stale");
    await saveRepoSelection(db, user.id, [app.id]);
    expect((await data().listOpenPullRequests()).map(({ number }) => number)).toEqual([1]);
    expect(await data().getRepository("acme/lib")).toBeNull();
    expect((await data().listPaletteEntries()).every(({ repo }) => repo === "acme/app")).toBe(true);

    github.pulls[2] = makePull(lib, 3, { ...merged, ...ago(1) });
    await run("manual");
    await saveRepoSelection(db, user.id, [app.id, lib.id]);
    await run("stale");
    expect((await data().listPullRequests({ state: "MERGED", sort: "created-asc", page: 1 })).items.map(({ number }) => number).sort()).toEqual([2, 3]);
  });

  it("also fetches repos that are chosen while a sync runs", async () => {
    let isDone = false;
    github.intercept = async ({ operation }) => {
      if (operation !== "DiscoverIssues" || isDone) return;
      isDone = true;
      await vi.waitFor(async () => expect(await repoRows()).toHaveLength(2));
      await saveRepoSelection(db, user.id, [lib.id]);
    };
    expect(await run("stale")).toMatchObject({ selectedRepos: 1, pendingRepos: 0 });
    expect(await numbers()).toEqual([3, 5]);
  });

  it("refreshes the counts, and keeps the choice", async () => {
    await run("stale");
    await saveRepoSelection(db, user.id, [app.id]);
    await run("stale");
    github.pulls = [makePull(app, 1, { ...merged, ...ago(0) })];
    github.issues = [];
    await run("discover");
    expect(await data().listContributedRepos()).toMatchObject([
      { id: app.id, isSelected: true, pullRequests: { open: 0, merged: 1, closed: 0 }, issues: { open: 0, closed: 0 } },
    ]);
    expect((await repoRows())[0]?.syncedThrough).not.toBeNull();
  });

  it("splits many repos over several searches", async () => {
    github.repos = Array.from({ length: 45 }, (_, index) => makeRepo(`acme/repo-${index}`));
    github.pulls = github.repos.map((repo, index) => makePull(repo, index + 1));
    github.issues = [];
    await sync();
    expect(await pulls()).toHaveLength(45);
    expect(new Set(github.searches("OpenPullRequests")).size).toBe(3);
  });

  describe("going back in time", () => {
    beforeEach(async () => {
      github.pulls = [makePull(app, 1, ago(1)), makePull(app, 2, ago(120)), makePull(app, 3, { ...merged, ...ago(900) })];
      github.issues = [makeIssue(app, 4, ago(130))];
      await run("stale");
      await saveRepoSelection(db, user.id, [app.id]);
      await run("stale");
    });

    it("starts with three months", async () => {
      expect(await numbers()).toEqual([1]);
      expect(github.searches("OpenPullRequests")[0]).toContain("updated:>=");
    });

    it("goes back step by step, over empty stretches, until nothing is left", async () => {
      github.calls = [];
      const first = await run("older");
      expect(await numbers()).toEqual([1, 2, 4]);
      expect(Date.now() - Date.parse(first.historySince!)).toBeLessThan(190 * 86_400_000);
      // Only the new stretch is fetched, not everything again.
      expect(github.searches("OpenPullRequests")).toEqual([expect.stringMatching(/updated:\S+\.\.\S+/)]);

      expect(await run("older")).toMatchObject({ historySince: null });
      expect(await numbers()).toEqual([1, 2, 3, 4]);
      expect(await acquireLease(db, user.id, "older")).toBeNull();
      expect((await run("manual")).warnings).toEqual([]);
    });

    it("leaves the limit where it was when a step fails", async () => {
      const before = (await data().getSyncStatus()).historySince;
      github.intercept = ({ operation }) => (operation === "Issues" ? new Response("", { status: 502 }) : undefined);
      expect(await run("older")).toMatchObject({ status: "error", historySince: before });
      expect((await data().listOpenPullRequests()).map(({ number }) => number)).toEqual([1]);
      github.intercept = () => undefined;
      await run("older");
      expect(await numbers()).toEqual([1, 2, 4]);
    });
  });
});

describe("later syncs", () => {
  it("fetches all open PRs, and only what changed of the rest", async () => {
    github.pulls = [makePull(app, 1), makePull(app, 2, merged)];
    github.issues = [makeIssue(app, 3)];
    await sync();
    const first = (await repoRows())[0];
    github.calls = [];

    // Checks and conflicts change without a new updatedAt.
    github.pulls[0] = makePull(app, 1, { mergeable: "CONFLICTING" });
    github.issues.push(makeIssue(app, 4, { updatedAt: new Date().toISOString() }));
    await sync();

    expect((await pulls())[0]?.mergeable).toBe("CONFLICTING");
    expect(await issueRows()).toHaveLength(2);
    expect(github.searches("OpenPullRequests")[0]).not.toContain("updated:");
    const since = /updated:>=(\S+)/.exec(github.searches("PullRequests")[0] ?? "")?.[1];
    expect(Date.parse(since ?? "")).toBeLessThan(first!.syncedThrough!.getTime());
    expect((await repoRows())[0]!.syncedThrough!.getTime()).toBeGreaterThan(first!.syncedThrough!.getTime());
  });

  it("changes nothing when it runs twice", async () => {
    github.pulls = [makePull(app, 1), makePull(lib, 2, merged)];
    github.issues = [makeIssue(app, 3)];
    await sync();
    const read = async () => [
      await pulls(),
      await issueRows(),
      (await repoRows()).map((row) => ({ ...row, syncedThrough: null })),
    ];
    const before = await read();
    await sync();
    expect(await read()).toEqual(before);
  });

  it("clears the open-only fields when a PR closes, but keeps its review state", async () => {
    const comment = { nodes: [{ createdAt: "2026-05-01T00:00:00Z", author: { __typename: "User", login: "ann", databaseId: 5 } }] };
    const review = { nodes: [{ state: "APPROVED" as const, submittedAt: "2026-05-01T00:00:00Z", author: null }] };
    github.pulls = [makePull(app, 1, { comments: comment, latestOpinionatedReviews: review })];
    await sync();
    expect((await pulls())[0]).toMatchObject({ reviewState: "approved", otherActivityBy: "ann", mergeable: "MERGEABLE" });

    github.pulls = [makePull(app, 1, { ...merged, updatedAt: new Date().toISOString(), latestOpinionatedReviews: review })];
    await sync();
    expect((await pulls())[0]).toMatchObject({
      state: "MERGED",
      reviewState: "approved",
      mergeable: "UNKNOWN",
      otherActivityAt: null,
      otherActivityBy: null,
      ownActivityAt: null,
    });
  });

  it("looks up open PRs that the search left out", async () => {
    github.pulls = [makePull(app, 1)];
    await sync();
    // Closed long ago as far as the search knows, so neither search returns it.
    github.pulls = [makePull(app, 1, { state: "CLOSED" })];
    await sync();
    expect((await pulls())[0]).toMatchObject({ state: "CLOSED", unavailableAt: null });
  });

  it("looks up open issues only when the number of open ones differs", async () => {
    github.issues = [makeIssue(app, 1), makeIssue(app, 2)];
    await sync();
    expect(github.searches("IssuesById")).toHaveLength(0);
    github.issues = [makeIssue(app, 1), makeIssue(app, 2, { state: "CLOSED" })];
    await sync();
    expect((await issueRows()).map((row) => row.state)).toEqual(["OPEN", "CLOSED"]);
  });
});

describe("repos and items that change or disappear", () => {
  it("follows renames, even of repos without recent activity", async () => {
    github.pulls = [makePull(app, 1, merged)];
    await sync();
    github.repos = [{ ...app, nameWithOwner: "acme/renamed" }];
    await sync();
    expect((await repoRows()).map(({ nameWithOwner }) => nameWithOwner)).toEqual(["acme/renamed", "acme/lib"]);
  });

  it("marks a deleted repo with its items, and clears the mark when it returns", async () => {
    github.pulls = [makePull(app, 1), makePull(lib, 2)];
    github.issues = [makeIssue(app, 3, { state: "CLOSED" })];
    await sync();
    github.repos = [lib];
    const status = await sync();
    expect(status.warnings).toEqual([{ code: "items_unavailable", count: 2 }]);
    expect((await repoRows()).map(({ unavailableAt }) => unavailableAt !== null)).toEqual([true, false]);
    expect((await getUserData(user.id, db).listOpenPullRequests()).map(({ number }) => number)).toEqual([2]);
    expect((await sync()).warnings).toEqual([]);

    github.repos = [app, lib];
    await sync();
    expect((await repoRows()).every(({ unavailableAt }) => unavailableAt === null)).toBe(true);
  });

  it("marks deleted PRs and issues, and clears the mark when they return", async () => {
    github.pulls = [makePull(app, 1), makePull(app, 2)];
    github.issues = [makeIssue(app, 3), makeIssue(app, 4)];
    const all = { pulls: github.pulls, issues: github.issues };
    await sync();
    github.pulls = all.pulls.slice(1);
    github.issues = all.issues.slice(1);
    expect((await sync()).warnings).toEqual([{ code: "items_unavailable", count: 2 }]);
    expect((await pulls()).map(({ unavailableAt }) => unavailableAt !== null)).toEqual([true, false]);
    expect((await issueRows()).map(({ unavailableAt }) => unavailableAt !== null)).toEqual([true, false]);

    Object.assign(github, all);
    await sync();
    expect([...(await pulls()), ...(await issueRows())].every(({ unavailableAt }) => unavailableAt === null)).toBe(true);
  });

  it("marks nothing when access is refused", async () => {
    github.pulls = [makePull(app, 1)];
    await sync();
    github.pulls = [];
    github.intercept = ({ operation, variables }) => {
      if (!operation.endsWith("ById")) return;
      const errors = variables.ids!.map((_, index) => ({ type: "FORBIDDEN", message: "SAML", path: ["nodes", index] }));
      return json({ data: { nodes: variables.ids!.map(() => null) }, errors });
    };
    const status = await sync();
    expect((await pulls())[0]?.unavailableAt).toBeNull();
    expect((await repoRows())[0]?.unavailableAt).toBeNull();
    // Both repos and the PR.
    expect(status.warnings).toEqual([{ code: "partial_data", count: 3 }]);
  });
});

describe("failures", () => {
  it("keeps partial data and counts what is missing", async () => {
    github.pulls = [makePull(app, 1), makePull(app, 2)];
    github.intercept = ({ operation }) =>
      operation === "OpenPullRequests"
        ? json({
            data: { search: { issueCount: 2, pageInfo: { hasNextPage: false, endCursor: null }, nodes: [github.pulls[0], null] } },
            errors: [{ type: "FORBIDDEN", message: "SAML", path: ["search", "nodes", 1] }],
          })
        : undefined;
    const status = await sync();
    expect(await pulls()).toHaveLength(1);
    expect(status).toMatchObject({ status: "idle", warnings: [{ code: "partial_data", count: 1 }] });
  });

  it("keeps old data and synced_through, and recovers later", async () => {
    github.pulls = [makePull(app, 1)];
    await sync();
    const before = await state();
    const syncedBefore = (await repoRows()).map(({ syncedThrough }) => syncedThrough);
    github.intercept = ({ operation }) => (operation === "Issues" ? new Response("", { status: 502 }) : undefined);
    const failed = await sync();
    expect(failed).toMatchObject({ status: "error", error: { code: "github_unavailable" }, lastSyncedAt: before!.lastSyncedAt!.toISOString() });
    expect((await repoRows()).map(({ syncedThrough }) => syncedThrough)).toEqual(syncedBefore);
    expect(await pulls()).toHaveLength(1);

    github.intercept = () => undefined;
    expect(await sync()).toMatchObject({ status: "idle", error: null });
  });

  it("stops at a rate limit and doesn't start again before its end", async () => {
    github.intercept = () => json({ message: "slow down" }, { status: 403, headers: { "retry-after": "300" } });
    const status = await sync();
    expect(status.error).toMatchObject({ code: "rate_limit" });
    expect(Date.parse(status.error!.retryAt!)).toBeGreaterThan(Date.now() + 290_000);
    expect(await acquireLease(db, user.id, "manual")).toBeNull();

    await db.update(syncStates).set({ retryAt: sql`now() - interval '1 second'` }).where(eq(syncStates.userId, user.id));
    expect(await acquireLease(db, user.id, "manual")).not.toBeNull();
  });

  it("asks for a new sign-in when the token was revoked, without logging it", async () => {
    github.intercept = () => json({ message: "Bad credentials" }, { status: 401 });
    expect((await sync()).error).toEqual({ code: "auth", retryAt: null });
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain(user.token);
  });

  it("renews an expiring token once for parallel requests", async () => {
    await saveTokens(db, user.id, { accessToken: "old", expiresInSeconds: 60, refreshToken: "once" });
    let renewals = 0;
    const fetchFn: typeof fetch = async (url, init) => {
      if (!String(url).includes("/login/oauth/")) return github.fetch(url, init);
      renewals++;
      // Still about to expire, so each later request has to renew again.
      return json({ access_token: "new", expires_in: 60, refresh_token: `next-${renewals}` });
    };
    const inFlight = new Set<string>();
    const guarded: typeof fetch = async (url, init) => {
      const used = String(init?.body);
      if (!used.includes("refresh_token=")) return fetchFn(url, init);
      expect(inFlight.has(used)).toBe(false);
      inFlight.add(used);
      return fetchFn(url, init);
    };
    await runSync(db, await acquire(), { fetch: guarded, sleep: async () => undefined });
    expect((await getUserData(user.id, db).getSyncStatus()).error).toBeNull();
    expect(renewals).toBeGreaterThan(0);
  });

  it("stops the other fetches when one fails", async () => {
    github.pulls = Array.from({ length: 200 }, (_, index) => makePull(app, index + 1));
    github.intercept = ({ operation }) =>
      operation === "Issues" ? json({ message: "slow down" }, { status: 403, headers: { "retry-after": "60" } }) : undefined;
    expect((await sync()).error?.code).toBe("rate_limit");
    expect(github.searches("OpenPullRequests").length).toBeLessThan(4);
    const calls = github.calls.length;
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(github.calls).toHaveLength(calls);
  });

  it("refuses a token of another account", async () => {
    Object.assign(github.user, { githubId: user.githubId + 1 });
    expect((await sync()).error?.code).toBe("auth");
  });
});

describe("one sync at a time", () => {
  it("lets one of several simultaneous requests start", async () => {
    const runs = await Promise.all(Array.from({ length: 8 }, () => acquireLease(db, user.id, "manual")));
    expect(runs.filter(Boolean)).toHaveLength(1);
  });

  it("skips automatic syncs soon after the last one, but not manual ones", async () => {
    await sync();
    // An idle row has an old heartbeat too, which must not count as a dead run.
    await ageHeartbeat();
    expect(await acquireLease(db, user.id, "stale")).toBeNull();
    expect(await acquireLease(db, user.id, "manual")).not.toBeNull();
  });

  it("starts an automatic sync when the last one is old", async () => {
    await sync();
    const old = sql`now() - interval '6 minutes'`;
    await db.update(syncStates).set({ lastSyncedAt: old, lastAttemptAt: old }).where(eq(syncStates.userId, user.id));
    expect(await acquireLease(db, user.id, "stale")).not.toBeNull();
  });

  it("shows a dead run as failed, and lets another take over", async () => {
    const dead = await acquire();
    await ageHeartbeat();
    expect(await getUserData(user.id, db).getSyncStatus()).toMatchObject({ status: "error", phase: null, error: { code: "unknown" } });

    const next = await acquireLease(db, user.id, "stale");
    expect(next).not.toBeNull();
    const write = vi.fn();
    await expect(writeWithLease(db, dead, write)).rejects.toThrow(LeaseLostError);
    expect(write).not.toHaveBeenCalled();

    // The old run wakes up, and may neither write nor touch the new run's state.
    github.pulls = [makePull(app, 1)];
    await runSync(db, dead, { fetch: github.fetch });
    expect(await pulls()).toHaveLength(0);
    expect(await state()).toMatchObject({ status: "running", runId: next!.runId });
  });

  it("stops quietly when the account is deleted halfway through", async () => {
    github.pulls = [makePull(app, 1)];
    github.intercept = async ({ operation }) => {
      if (operation === "PullRequests") await db.delete(users).where(eq(users.id, user.id));
    };
    await runSync(db, await acquire(), { fetch: github.fetch });
    expect([await pulls(), await repoRows(), await issueRows(), await state()]).toEqual([[], [], [], undefined]);
    expect(console.error).not.toHaveBeenCalled();
    expect(await acquireLease(db, user.id, "manual")).toBeNull();
  });

  it("doesn't deadlock when the account is deleted during a write", async () => {
    const run = await acquire();
    const write = writeWithLease(db, run, async (tx) => {
      await tx.execute(sql`select pg_sleep(0.2)`);
      await tx.insert(repos).values({ userId: user.id, githubId: "R_x", nameWithOwner: "a/b", url: "https://github.com/a/b" });
    });
    await new Promise((resolve) => setTimeout(resolve, 50));
    await db.delete(users).where(eq(users.id, user.id));
    await write;
    expect(await db.select().from(repos).where(eq(repos.userId, user.id))).toEqual([]);
  });
});
