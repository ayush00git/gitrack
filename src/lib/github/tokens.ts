import "server-only";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import type { Database } from "@/db/client";
import { githubTokens } from "@/db/schema";
import { decryptToken, encryptToken, TokenDecryptionError } from "@/lib/crypto/token-cipher";
import { GitHubError } from "./errors";

const TOKEN_URL = "https://github.com/login/oauth/access_token";
const REFRESH_WHEN_LEFT_MS = 10 * 60_000;
const TIMEOUT_MS = 15_000;

/** A token response from GitHub. Only apps with expiring tokens get the optional fields. */
export interface GitHubTokens {
  accessToken: string;
  expiresInSeconds?: number;
  refreshToken?: string;
  refreshTokenExpiresInSeconds?: number;
}

type Executor = Pick<Database, "select" | "insert" | "update">;

function toColumns(userId: string, tokens: GitHubTokens) {
  const now = Date.now();
  const expiry = (seconds: number | undefined) => (seconds ? new Date(now + seconds * 1000) : null);
  return {
    accessTokenEncrypted: encryptToken(tokens.accessToken, userId),
    accessTokenExpiresAt: expiry(tokens.expiresInSeconds),
    refreshTokenEncrypted: tokens.refreshToken ? encryptToken(tokens.refreshToken, userId) : null,
    refreshTokenExpiresAt: expiry(tokens.refreshTokenExpiresInSeconds),
    updatedAt: new Date(now),
  };
}

export async function saveTokens(db: Executor, userId: string, tokens: GitHubTokens): Promise<void> {
  const columns = toColumns(userId, tokens);
  await db
    .insert(githubTokens)
    .values({ userId, ...columns })
    .onConflictDoUpdate({ target: githubTokens.userId, set: columns });
}

const refreshResponse = z.union([
  z.object({
    access_token: z.string().min(1),
    expires_in: z.coerce.number().optional(),
    refresh_token: z.string().optional(),
    refresh_token_expires_in: z.coerce.number().optional(),
  }),
  z.object({ error: z.string() }),
]);

async function requestRefresh(refreshToken: string, fetchFn: typeof fetch): Promise<GitHubTokens> {
  let response: Response;
  try {
    response = await fetchFn(TOKEN_URL, {
      method: "POST",
      headers: { Accept: "application/json", "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: process.env.AUTH_GITHUB_ID ?? "",
        client_secret: process.env.AUTH_GITHUB_SECRET ?? "",
        grant_type: "refresh_token",
        refresh_token: refreshToken,
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    throw new GitHubError("github_unavailable", "GitHub couldn't be reached to renew the token.");
  }
  if (response.status >= 500) {
    throw new GitHubError("github_unavailable", `Renewing the token failed with HTTP ${response.status}.`);
  }
  if (response.status === 429) {
    throw new GitHubError("rate_limit", "GitHub is limiting token renewals.", new Date(Date.now() + 60_000));
  }
  const body = refreshResponse.safeParse(await response.json().catch(() => null));
  if (!body.success) throw new GitHubError("unknown", "GitHub sent an unexpected token response.");
  if ("error" in body.data) {
    // Anything else, such as wrong client credentials, won't be fixed by signing in again.
    const code = body.data.error === "bad_refresh_token" ? "auth" : "unknown";
    throw new GitHubError(code, "GitHub refused to renew the token.");
  }
  return {
    accessToken: body.data.access_token,
    expiresInSeconds: body.data.expires_in,
    refreshToken: body.data.refresh_token,
    refreshTokenExpiresInSeconds: body.data.refresh_token_expires_in,
  };
}

function decrypt(encrypted: string, userId: string): string {
  try {
    return decryptToken(encrypted, userId);
  } catch (error) {
    // For example after TOKEN_ENCRYPTION_KEY changed. Signing in again stores a readable token.
    if (error instanceof TokenDecryptionError) throw new GitHubError("auth", error.message);
    throw error;
  }
}

/** A usable access token for the user, renewed first when it is about to expire. */
export async function getAccessToken(db: Executor, userId: string, fetchFn: typeof fetch = fetch): Promise<string> {
  const [row] = await db.select().from(githubTokens).where(eq(githubTokens.userId, userId));
  if (!row) throw new GitHubError("auth", "No GitHub token is stored for this user.");

  const expiresAt = row.accessTokenExpiresAt?.getTime() ?? Infinity;
  if (expiresAt - Date.now() > REFRESH_WHEN_LEFT_MS) return decrypt(row.accessTokenEncrypted, userId);

  const refreshExpired = (row.refreshTokenExpiresAt?.getTime() ?? Infinity) <= Date.now();
  if (!row.refreshTokenEncrypted || refreshExpired) {
    if (expiresAt > Date.now()) return decrypt(row.accessTokenEncrypted, userId);
    throw new GitHubError("auth", "The GitHub token has expired.");
  }

  const renewed = await requestRefresh(decrypt(row.refreshTokenEncrypted, userId), fetchFn);
  // Refresh tokens work once. If a new sign-in replaced this one meanwhile, keep the newer row.
  await db
    .update(githubTokens)
    .set(toColumns(userId, renewed))
    .where(and(eq(githubTokens.userId, userId), eq(githubTokens.refreshTokenEncrypted, row.refreshTokenEncrypted)));
  return renewed.accessToken;
}
