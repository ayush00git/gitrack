import "server-only";
import { setTimeout as delay } from "node:timers/promises";
import { GitHubError } from "./errors";

const GRAPHQL_URL = "https://api.github.com/graphql";
const TIMEOUT_MS = 20_000;
const ATTEMPTS = 3;
/** GitHub asks for at least a minute's pause after a secondary limit that names no time. */
const SECONDARY_LIMIT_WAIT_MS = 60_000;

export interface GraphQLError {
  type?: string;
  message: string;
  path?: (string | number)[];
}

export interface GraphQLResult<T> {
  data: T;
  /** GitHub can answer with data and errors at once; the parts that failed are null in `data`. */
  errors: GraphQLError[];
  /** The page size that worked, which is smaller than requested if GitHub timed out on it. */
  first: number | null;
}

export interface GraphQLVariables {
  /** Page size. Halved on each retry, because heavy pages are what makes GitHub time out. */
  first?: number;
  [name: string]: unknown;
}

export interface GitHubClient {
  query<T>(query: string, variables: GraphQLVariables): Promise<GraphQLResult<T>>;
}

interface ClientOptions {
  /** Called before every request, so a token that expires halfway through a sync gets renewed. */
  getToken: () => Promise<string>;
  fetch?: typeof fetch;
  sleep?: (ms: number) => Promise<unknown>;
}

interface ResponseBody {
  data?: unknown;
  errors?: GraphQLError[];
  message?: string;
}

/** Worth repeating the request, unlike a GitHubError. */
class TransientError extends Error {}

function rateLimitError(headers: Headers): GitHubError {
  const retryAfter = Number(headers.get("retry-after"));
  const reset = Number(headers.get("x-ratelimit-reset"));
  let retryAt = Date.now() + SECONDARY_LIMIT_WAIT_MS;
  if (retryAfter > 0) retryAt = Date.now() + retryAfter * 1000;
  // One second more, because the reset time has no fractions.
  else if (headers.get("x-ratelimit-remaining") === "0" && reset > 0) retryAt = (reset + 1) * 1000;
  return new GitHubError("rate_limit", "GitHub's rate limit was reached.", new Date(retryAt));
}

const mentionsRateLimit = (message: string | undefined) => /rate limit|abuse detection/i.test(message ?? "");

const isRateLimitError = (error: GraphQLError) =>
  error.type === "RATE_LIMITED" || error.type === "RATE_LIMIT" || mentionsRateLimit(error.message);

const isTransientGraphQLError = (error: GraphQLError) =>
  error.type === "RESOURCE_LIMITS_EXCEEDED" || /something went wrong|timed? ?out/i.test(error.message);

function assertOk(response: Response, body: ResponseBody | null): void {
  const { status, headers } = response;
  if (status === 401) throw new GitHubError("auth", "GitHub rejected the token.");
  if (status === 403 || status === 429) {
    const isLimited =
      status === 429 ||
      headers.has("retry-after") ||
      headers.get("x-ratelimit-remaining") === "0" ||
      mentionsRateLimit(body?.message);
    if (isLimited) throw rateLimitError(headers);
  }
  if (status >= 500) throw new TransientError(`HTTP ${status}`);
  if (!response.ok) throw new GitHubError("unknown", `GitHub answered with HTTP ${status}.`);
}

export function createGitHubClient({ getToken, fetch: fetchFn = fetch, sleep = delay }: ClientOptions): GitHubClient {
  async function send(query: string, variables: GraphQLVariables) {
    const token = await getToken();
    let response: Response;
    let text: string;
    try {
      response = await fetchFn(GRAPHQL_URL, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
          "User-Agent": "gitrack",
          // Without this, older items come back with legacy ids that GitHub plans to drop.
          "X-Github-Next-Global-ID": "1",
        },
        body: JSON.stringify({ query, variables }),
        cache: "no-store",
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      text = await response.text();
    } catch {
      throw new TransientError("network error or timeout");
    }

    let body: ResponseBody | null = null;
    try {
      body = JSON.parse(text) as ResponseBody | null;
    } catch {
      // Gateway errors are HTML. The status below says enough.
    }
    assertOk(response, body);
    const errors = body?.errors ?? [];
    if (errors.some(isRateLimitError)) throw rateLimitError(response.headers);
    return { data: body?.data ?? null, errors };
  }

  return {
    async query<T>(query: string, variables: GraphQLVariables): Promise<GraphQLResult<T>> {
      let first = variables.first ?? null;
      for (let attempt = 1; ; attempt++) {
        const isLastAttempt = attempt === ATTEMPTS;
        try {
          const { data, errors } = await send(query, first === null ? variables : { ...variables, first });
          const isTransient = errors.some(isTransientGraphQLError);
          if (data && (!isTransient || isLastAttempt)) return { data: data as T, errors, first };
          if (!isTransient && errors.length > 0) {
            throw new GitHubError("unknown", `GitHub rejected the query (${errors[0]?.type ?? "no error type"}).`);
          }
          throw new TransientError("incomplete answer");
        } catch (error) {
          if (!(error instanceof TransientError)) throw error;
          if (isLastAttempt) {
            throw new GitHubError("github_unavailable", `GitHub didn't answer after ${ATTEMPTS} tries: ${error.message}.`);
          }
        }
        if (first !== null) first = Math.max(1, Math.ceil(first / 2));
        await sleep(attempt * 1_500);
      }
    },
  };
}
