import { Auth } from "@auth/core";
import { getToken } from "@auth/core/jwt";
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createUser } from "./support/db";
import { getDb } from "@/db/client";
import { githubTokens, syncStates, users } from "@/db/schema";
import { deleteAccount } from "@/lib/auth/delete-account";
import { authOptions } from "@/lib/auth/options";
import { isSameOrigin } from "@/lib/auth/same-origin";
import { recordSignIn } from "@/lib/auth/sign-in";
import { decryptToken } from "@/lib/crypto/token-cipher";
import { GitHubError } from "@/lib/github/errors";
import { getAccessToken, saveTokens } from "@/lib/github/tokens";

const db = getDb();
const storedTokens = async (userId: string) => (await db.select().from(githubTokens).where(eq(githubTokens.userId, userId)))[0];

beforeEach(() => {
  vi.stubEnv("AUTH_GITHUB_ID", "client-id");
  vi.stubEnv("AUTH_GITHUB_SECRET", "client-secret");
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("signing in", () => {
  it("recognises a renamed account by its numeric id, and a reused login as someone new", async () => {
    const user = await createUser();
    const profile = { githubId: user.githubId, login: "new-login", name: "N", avatarUrl: "a" };
    expect(await recordSignIn(db, profile, { accessToken: "t" })).toBe(user.id);
    const stranger = await createUser();
    expect(await recordSignIn(db, { ...profile, githubId: stranger.githubId }, { accessToken: "t" })).not.toBe(user.id);
  });

  it("clears an auth error, so the next page load syncs, but no other error", async () => {
    const [expired, limited] = [await createUser(), await createUser()];
    for (const [user, errorCode] of [[expired, "auth"], [limited, "rate_limit"]] as const) {
      await db.insert(syncStates).values({ userId: user.id, status: "error", errorCode, lastAttemptAt: new Date() });
      await recordSignIn(db, { ...user, name: null, avatarUrl: "a" }, { accessToken: "t" });
    }
    const read = async (id: string) => (await db.select().from(syncStates).where(eq(syncStates.userId, id)))[0];
    expect(await read(expired.id)).toMatchObject({ status: "idle", errorCode: null, lastAttemptAt: null });
    expect(await read(limited.id)).toMatchObject({ status: "error", errorCode: "rate_limit" });
  });
});

describe("the OAuth flow", () => {
  const secret = "test-secret-test-secret-test-secret";
  const origin = "http://localhost:3000";
  const call = (path: string, init?: RequestInit) =>
    Auth(new Request(`${origin}/api/auth${path}`, init), { ...authOptions, secret, trustHost: true, basePath: "/api/auth" });
  const cookiesOf = (...responses: Response[]) =>
    responses.flatMap((response) => response.headers.getSetCookie()).map((cookie) => cookie.split(";")[0]).join("; ");

  async function start() {
    const csrf = await call("/csrf");
    const { csrfToken } = (await csrf.clone().json()) as { csrfToken: string };
    const signin = await call("/signin/github", {
      method: "POST",
      headers: { cookie: cookiesOf(csrf), "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ csrfToken, callbackUrl: origin }),
    });
    return { url: new URL(signin.headers.get("location")!), cookie: cookiesOf(csrf, signin) };
  }

  beforeEach(() => {
    // Auth.js fills these in from the environment in its Next.js wrapper, which tests don't go through.
    Object.assign(authOptions.providers[0]!, {
      options: { ...(authOptions.providers[0] as { options: object }).options, clientId: "client-id", clientSecret: "client-secret" },
    });
  });

  it("asks for read:user only, and puts nothing but our user id in the cookie", async () => {
    const { githubId, id } = await createUser();
    const { url, cookie } = await start();
    expect(url.origin + url.pathname).toBe("https://github.com/login/oauth/authorize");
    expect(url.searchParams.get("scope")).toBe("read:user");
    expect(url.searchParams.get("code_challenge_method")).toBe("S256");

    const requested: string[] = [];
    vi.stubGlobal("fetch", async (input: string | URL | Request) => {
      const target = String(input instanceof Request ? input.url : input);
      requested.push(target);
      return target.includes("access_token")
        ? Response.json({ access_token: "gho_new", token_type: "bearer", scope: "read:user", expires_in: 28_800, refresh_token: "ghr_new", refresh_token_expires_in: 15_897_600 })
        : Response.json({ id: githubId, login: "octo", name: null, email: "private@example.com", avatar_url: "https://avatars.githubusercontent.com/u/1" });
    });
    const callback = await call(`/callback/github?code=abc&state=${url.searchParams.get("state")}`, { headers: { cookie } });
    expect(callback.headers.get("location")).toBe(origin);
    expect(requested).toEqual(["https://github.com/login/oauth/access_token", "https://api.github.com/user"]);

    const headers = { cookie: cookiesOf(callback) };
    const token = await getToken({ req: { headers: new Headers(headers) }, secret });
    expect(Object.keys(token ?? {}).sort()).toEqual(["exp", "iat", "jti", "sub"]);
    expect(token?.sub).toBe(id);
    const session: unknown = await (await call("/session", { headers })).json();
    expect(session).toEqual({ expires: expect.any(String) as string, user: { id } });

    const stored = await storedTokens(id);
    expect(decryptToken(stored!.accessTokenEncrypted, id)).toBe("gho_new");
    expect(decryptToken(stored!.refreshTokenEncrypted!, id)).toBe("ghr_new");
    expect(stored!.accessTokenExpiresAt!.getTime()).toBeGreaterThan(Date.now() + 28_000_000);
  });

  it("returns to the landing page with an error code", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const { url, cookie } = await start();
    const state = url.searchParams.get("state");
    const cancelled = await call(`/callback/github?error=access_denied&state=${state}`, { headers: { cookie } });
    expect(cancelled.headers.get("location")).toBe(`${origin}/?error=OAuthCallbackError`);
    const forged = await call("/callback/github?code=abc&state=forged", { headers: { cookie } });
    expect(forged.headers.get("location")).toBe(`${origin}/?error=Configuration`);
  });
});

describe("access tokens", () => {
  const EXPIRING = { accessToken: "old", expiresInSeconds: 60, refreshToken: "refresh-1", refreshTokenExpiresInSeconds: 1_000 };
  const answer = (body: unknown, status = 200) => vi.fn<typeof fetch>(async () => Response.json(body, { status }));
  const codeOf = (promise: Promise<string>) => promise.then(() => "ok", (error: unknown) => (error instanceof GitHubError ? error.code : "other"));

  it("uses a token without expiry as it is", async () => {
    const user = await createUser();
    const fetchFn = answer({});
    expect(await getAccessToken(db, user.id, fetchFn)).toBe(user.token);
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it("renews a token close to expiry and stores the new refresh token", async () => {
    const { id } = await createUser();
    await saveTokens(db, id, EXPIRING);
    const fetchFn = answer({ access_token: "new", expires_in: 28_800, refresh_token: "refresh-2", refresh_token_expires_in: 15_897_600 });
    expect(await getAccessToken(db, id, fetchFn)).toBe("new");
    expect(String(fetchFn.mock.calls[0]?.[1]?.body)).toContain("grant_type=refresh_token&refresh_token=refresh-1");
    expect(decryptToken((await storedTokens(id))!.refreshTokenEncrypted!, id)).toBe("refresh-2");
    expect(await getAccessToken(db, id, fetchFn)).toBe("new");
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });

  it("doesn't overwrite a sign-in that happened during the renewal", async () => {
    const { id } = await createUser();
    await saveTokens(db, id, EXPIRING);
    await getAccessToken(db, id, async () => {
      await saveTokens(db, id, { accessToken: "from-sign-in" });
      return Response.json({ access_token: "new", refresh_token: "refresh-2" });
    });
    expect(decryptToken((await storedTokens(id))!.accessTokenEncrypted, id)).toBe("from-sign-in");
  });

  it("classifies failed renewals", async () => {
    const { id } = await createUser();
    await saveTokens(db, id, EXPIRING);
    expect(await codeOf(getAccessToken(db, id, answer({ error: "bad_refresh_token" })))).toBe("auth");
    expect(await codeOf(getAccessToken(db, id, answer({ error: "incorrect_client_credentials" })))).toBe("unknown");
    expect(await codeOf(getAccessToken(db, id, answer({}, 503)))).toBe("github_unavailable");
    expect(await codeOf(getAccessToken(db, id, async () => Promise.reject(new TypeError("offline"))))).toBe("github_unavailable");
    await saveTokens(db, id, { accessToken: "old", expiresInSeconds: -1 });
    expect(await codeOf(getAccessToken(db, id, answer({})))).toBe("auth");
  });

  it("asks for a new sign-in when the encryption key changed", async () => {
    const { id } = await createUser();
    vi.stubEnv("TOKEN_ENCRYPTION_KEY", Buffer.alloc(32, 9).toString("base64"));
    expect(await codeOf(getAccessToken(db, id))).toBe("auth");
  });
});

describe("deleting an account", () => {
  it("revokes the grant at GitHub with the user's token", async () => {
    const user = await createUser();
    const fetchFn = vi.fn<typeof fetch>(async () => new Response(null, { status: 204 }));
    expect(await deleteAccount(db, user.id, fetchFn)).toBe(true);
    expect(await db.select().from(users).where(eq(users.id, user.id))).toEqual([]);
    const [url, init] = fetchFn.mock.calls[0]!;
    expect([url, init?.method]).toEqual(["https://api.github.com/applications/client-id/grant", "DELETE"]);
    expect(init?.body).toBe(JSON.stringify({ access_token: user.token }));
    expect(new Headers(init?.headers).get("authorization")).toBe(`Basic ${btoa("client-id:client-secret")}`);
  });

  it("deletes the account even when GitHub fails", async () => {
    for (const fetchFn of [async () => new Response(null, { status: 404 }), async () => Promise.reject(new TypeError("offline"))]) {
      const { id } = await createUser();
      expect(await deleteAccount(db, id, fetchFn)).toBe(false);
      expect(await db.select().from(users).where(eq(users.id, id))).toEqual([]);
    }
  });
});

describe("cross-site requests", () => {
  const check = (headers: Record<string, string>) => isSameOrigin(new Request("http://localhost:3000/api/sync", { method: "POST", headers }));

  it("are refused", () => {
    vi.stubEnv("AUTH_URL", "http://localhost:3000");
    expect(check({ "sec-fetch-site": "same-origin" })).toBe(true);
    expect(check({ origin: "http://localhost:3000" })).toBe(true);
    expect(check({ "sec-fetch-site": "cross-site", origin: "http://localhost:3000" })).toBe(false);
    expect(check({ "sec-fetch-site": "same-site" })).toBe(false);
    expect(check({ origin: "https://evil.example" })).toBe(false);
    expect(check({ origin: "null" })).toBe(false);
    expect(check({})).toBe(false);
  });
});
