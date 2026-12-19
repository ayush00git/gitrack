import { eq, sql } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createUser, type TestUser } from "./support/db";
import { FakeGitHub, makePull, makeRepo } from "./support/fake-github";
import { GET as getFile } from "@/app/card/[login]/[file]/route";
import { GET as openMerge } from "@/app/card/[login]/open/[number]/route";
import { GET as getPreview } from "@/app/api/card/preview/route";
import { GET as getSettings, PUT } from "@/app/api/card/route";
import { getDb } from "@/db/client";
import { repos, syncStates, users } from "@/db/schema";
import { loadCard } from "@/lib/card/store";
import { acquireLease } from "@/lib/sync/lease";
import { runSync } from "@/lib/sync/run";
import type { CardSettings, CurrentUser } from "@/types/domain";

const mocks = vi.hoisted(() => ({ after: vi.fn(), currentUser: vi.fn<() => Promise<CurrentUser | null>>() }));
vi.mock("next/server", () => ({ after: mocks.after }));
vi.mock("@/lib/auth/current-user", () => ({ getCurrentUser: mocks.currentUser }));

const db = getDb();
let ann: TestUser;
let bob: TestUser;

const day = (n: number) => new Date(Date.UTC(2026, 0, n)).toISOString();
const signIn = (user: TestUser | null) =>
  mocks.currentUser.mockResolvedValue(user && { id: user.id, login: user.login, name: null, avatarUrl: "a" });

/** Two projects of other people, and one of their own. */
async function scan(user: TestUser) {
  const github = new FakeGitHub(user);
  const [app, lib, own] = [makeRepo("acme/app"), makeRepo("acme/lib"), makeRepo(`${user.login.toUpperCase()}/own`)];
  const merged = (n: number, title: string) => ({ state: "MERGED", mergedAt: day(n), title: `${title} by ${user.login}` }) as const;
  github.repos = [app, lib, own];
  github.pulls = [
    makePull(app, 1, merged(1, "Old")),
    makePull(app, 2, merged(5, "New")),
    makePull(app, 3),
    makePull(lib, 4, merged(9, "Latest")),
    makePull(own, 5, merged(10, "Own")),
  ];
  await runSync(db, (await acquireLease(db, user.id, "discover"))!, { fetch: github.fetch });
  return github;
}

const save = (change: Partial<Record<string, unknown>>, site = "same-origin") =>
  PUT(
    new Request("http://localhost/api/card", {
      method: "PUT",
      headers: { "sec-fetch-site": site },
      body: JSON.stringify({ isEnabled: true, includesOwnRepos: false, hiddenIds: [], ...change }),
    }),
  );
const file = (login: string, name = "skyline-dark.svg") =>
  getFile(new Request("http://localhost/"), { params: Promise.resolve({ login, file: name }) });
const target = async (login: string, number: string) =>
  (await openMerge(new Request("http://localhost/"), { params: Promise.resolve({ login, number }) })).headers.get("location");
const shown = async (user: TestUser) => (await loadCard(db, user)).projects.map(({ name, merged }) => [name, merged]);

beforeEach(async () => {
  vi.clearAllMocks();
  ann = await createUser();
  bob = await createUser();
  await scan(ann);
  signIn(ann);
});

describe("who can see a card", () => {
  it("shows nothing until its owner switches it on, and nothing after", async () => {
    expect((await file(ann.login)).status).toBe(404);
    expect(await target(ann.login, "1")).not.toContain("github.com");
    await save({});
    const response = await file(ann.login.toUpperCase());
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("image/svg+xml");
    expect(response.headers.get("content-security-policy")).toContain("default-src 'none'");
    await save({ isEnabled: false });
    expect((await file(ann.login)).status).toBe(404);
  });

  it("says the same for unknown people and for cards that are off", async () => {
    const [unknown, off] = [await file("nobody-at-all"), await file(bob.login)];
    expect([unknown.status, await unknown.text()]).toEqual([off.status, await off.text()]);
  });

  it("goes away with the account", async () => {
    await save({});
    await db.delete(users).where(eq(users.id, ann.id));
    expect((await file(ann.login)).status).toBe(404);
  });

  it("keeps settings and previews to the signed-in user", async () => {
    await scan(bob);
    await save({ hiddenIds: ["R_acme/app"] });
    signIn(bob);
    const settings = (await (await getSettings()).json()) as CardSettings;
    expect(settings.isEnabled).toBe(false);
    expect(settings.projects.every(({ isHidden }) => !isHidden)).toBe(true);
    expect(await (await getPreview(new Request("http://localhost/?file=merge-1-dark.svg"))).text()).toContain(bob.login);
    signIn(null);
    expect((await getSettings()).status).toBe(401);
    expect((await getPreview(new Request("http://localhost/?file=skyline-dark.svg"))).status).toBe(401);
    expect((await save({})).status).toBe(401);
  });

  it("refuses cross-site and invalid changes", async () => {
    expect((await save({}, "cross-site")).status).toBe(403);
    expect((await save({ isEnabled: "yes" })).status).toBe(400);
    expect((await file(ann.login)).status).toBe(404);
  });
});

describe("what a card shows", () => {
  it("counts merged PRs in other people's projects, and their own only on request", async () => {
    await save({});
    expect(await shown(ann)).toEqual([["acme/app", 2], ["acme/lib", 1]]);
    await save({ includesOwnRepos: true });
    expect((await shown(ann)).map(([name]) => name)).toContain(`${ann.login.toUpperCase()}/own`);
  });

  it("leaves hidden projects out, also after the next scan", async () => {
    await save({ hiddenIds: ["R_acme/app"] });
    await scan(ann);
    expect(await shown(ann)).toEqual([["acme/lib", 1]]);
    await save({ hiddenIds: [] });
    expect(await shown(ann)).toHaveLength(2);
  });

  it("links to the latest merged PRs, also several of one project", async () => {
    await save({});
    expect(await target(ann.login, "1")).toBe("https://github.com/acme/lib/pull/4");
    expect(await target(ann.login, "2")).toBe("https://github.com/acme/app/pull/2");
    expect(await target(ann.login, "3")).toBe("https://github.com/acme/app/pull/1");
    const settings = (await (await getSettings()).json()) as CardSettings;
    expect(settings.links.map((url) => url.split("/pull/")[1])).toEqual(["4", "2", "1"]);
    for (const number of ["4", "0", "9", "x", "1.5"]) expect(await target(ann.login, number)).not.toContain("github.com");
  });

  it("never links outside GitHub", async () => {
    await save({});
    await db.update(repos).set({ recentMerges: [{ number: 1, title: "x", url: "https://github.com.evil.test/x", mergedAt: day(30) }] }).where(eq(repos.userId, ann.id));
    expect(await target(ann.login, "1")).not.toContain("evil");
  });
});

describe("the daily refresh", () => {
  const age = (column: "discoveredAt" | "lastAttemptAt", hours: number) =>
    db.update(syncStates).set({ [column]: sql`now() - make_interval(hours => ${hours})` }).where(eq(syncStates.userId, ann.id));

  it("runs at most once a day however often the card is viewed, and hourly while it fails", async () => {
    expect(await acquireLease(db, ann.id, "card")).toBeNull();
    await age("discoveredAt", 30);
    expect(await acquireLease(db, ann.id, "card")).toBeNull();
    await age("lastAttemptAt", 2);
    expect(await acquireLease(db, ann.id, "card")).not.toBeNull();
  });

  it("brings the numbers up to date", async () => {
    await save({});
    const github = await scan(ann);
    github.pulls.push(makePull(makeRepo("acme/lib"), 6, { state: "MERGED", mergedAt: day(20), title: "Newest" }));
    await age("discoveredAt", 30);
    await age("lastAttemptAt", 2);
    await runSync(db, (await acquireLease(db, ann.id, "card"))!, { fetch: github.fetch });
    expect(await target(ann.login, "1")).toBe("https://github.com/acme/lib/pull/6");
  });

  it("starts after answering, once for all the images of a card", async () => {
    await save({});
    await file(ann.login);
    await file(ann.login, "merge-1-dark.svg");
    await file(ann.login, "footer-dark.svg");
    expect(mocks.after).toHaveBeenCalledTimes(1);
  });
});
