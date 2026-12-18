import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createUser, type TestUser } from "./support/db";
import { DELETE } from "@/app/api/account/route";
import { GET, POST } from "@/app/api/sync/route";
import { getDb } from "@/db/client";
import { syncStates, users } from "@/db/schema";
import type { CurrentUser, SyncStatus } from "@/types/domain";

const mocks = vi.hoisted(() => ({
  after: vi.fn(),
  signOut: vi.fn(),
  currentUser: vi.fn<() => Promise<CurrentUser | null>>(),
}));
vi.mock("next/server", () => ({ after: mocks.after }));
vi.mock("@/lib/auth/config", () => ({ signOut: mocks.signOut }));
vi.mock("@/lib/auth/current-user", () => ({ getCurrentUser: mocks.currentUser }));

const db = getDb();
let user: TestUser;

const request = (method: string, body?: unknown, site = "same-origin") =>
  new Request("http://localhost:3000/api", { method, headers: { "sec-fetch-site": site }, body: body ? JSON.stringify(body) : undefined });

beforeEach(async () => {
  vi.clearAllMocks();
  user = await createUser();
  mocks.currentUser.mockResolvedValue({ id: user.id, login: user.login, name: null, avatarUrl: "a" });
});

describe("/api/sync", () => {
  it("starts one sync after answering, and reports it as running", async () => {
    const first = await POST(request("POST", { reason: "stale" }));
    expect(first.status).toBe(202);
    expect((await first.json()) as SyncStatus).toMatchObject({ status: "running", isFirstImport: true });
    expect((await POST(request("POST", { reason: "manual" }))).status).toBe(202);
    expect(mocks.after).toHaveBeenCalledTimes(1);
    expect(((await (await GET()).json()) as SyncStatus).status).toBe("running");
  });

  it("refuses cross-site, invalid and signed-out requests", async () => {
    expect((await POST(request("POST", { reason: "manual" }, "cross-site"))).status).toBe(403);
    expect((await POST(request("POST", { reason: "other" }))).status).toBe(400);
    expect((await POST(request("POST"))).status).toBe(400);
    mocks.currentUser.mockResolvedValue(null);
    expect((await POST(request("POST", { reason: "manual" }))).status).toBe(401);
    expect((await GET()).status).toBe(401);
    expect(mocks.after).not.toHaveBeenCalled();
    expect(await db.select().from(syncStates).where(eq(syncStates.userId, user.id))).toEqual([]);
  });
});

describe("/api/account", () => {
  const exists = async () => (await db.select().from(users).where(eq(users.id, user.id))).length === 1;

  it("deletes the account, signs out and says whether GitHub dropped the grant", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(null, { status: 500 }));
    const response = await DELETE(request("DELETE"));
    expect(await response.json()).toEqual({ grantRevoked: false });
    expect(await exists()).toBe(false);
    expect(mocks.signOut).toHaveBeenCalledWith({ redirect: false });
    fetchMock.mockRestore();
  });

  it("refuses cross-site requests", async () => {
    expect((await DELETE(request("DELETE", undefined, "cross-site"))).status).toBe(403);
    expect(await exists()).toBe(true);
  });
});
