import { describe, expect, it, vi } from "vitest";
import { createGitHubClient } from "./client";
import { GitHubError } from "./errors";

const TOKEN = "gho_very_secret";
const ok = { data: { value: 1 } };

function setUp(...answers: (Response | Error)[]) {
  const requests: { first?: number }[] = [];
  const fetchFn = vi.fn<typeof fetch>(async (_url, init) => {
    requests.push((JSON.parse(String(init?.body)) as { variables: { first?: number } }).variables);
    const answer = answers.shift();
    if (!answer) throw new Error("Unexpected request");
    if (answer instanceof Error) throw answer;
    return answer;
  });
  const sleep = vi.fn(async () => undefined);
  const client = createGitHubClient({ getToken: async () => TOKEN, fetch: fetchFn, sleep });
  return { client, requests, sleep };
}

async function failure(promise: Promise<unknown>): Promise<GitHubError> {
  const error: unknown = await promise.then(
    () => null,
    (reason: unknown) => reason,
  );
  if (!(error instanceof GitHubError)) throw new Error("Expected a GitHubError");
  expect(error.message).not.toContain(TOKEN);
  return error;
}

const secondsFromNow = (date: Date | null) => Math.round(((date?.getTime() ?? 0) - Date.now()) / 1000);

describe("GitHub client", () => {
  it("returns data", async () => {
    const { client } = setUp(Response.json(ok));
    expect(await client.query("q", { first: 20 })).toEqual({ data: { value: 1 }, errors: [], first: 20 });
  });

  it("reports a rejected token as auth, without retrying", async () => {
    const { client, requests } = setUp(Response.json({ message: "Bad credentials" }, { status: 401 }));
    expect((await failure(client.query("q", {}))).code).toBe("auth");
    expect(requests).toHaveLength(1);
  });

  it("reads the reset time of a primary limit that comes with HTTP 200", async () => {
    const reset = Math.floor(Date.now() / 1000) + 900;
    const { client } = setUp(
      Response.json(
        { errors: [{ type: "RATE_LIMITED", message: "API rate limit exceeded" }] },
        { headers: { "x-ratelimit-remaining": "0", "x-ratelimit-reset": String(reset) } },
      ),
    );
    const error = await failure(client.query("q", {}));
    expect(error.code).toBe("rate_limit");
    expect(error.retryAt?.getTime()).toBe((reset + 1) * 1000);
  });

  it("obeys retry-after on a secondary limit", async () => {
    const { client } = setUp(Response.json({ message: "slow down" }, { status: 429, headers: { "retry-after": "120" } }));
    const error = await failure(client.query("q", {}));
    expect(error.code).toBe("rate_limit");
    expect(secondsFromNow(error.retryAt)).toBe(120);
  });

  it.each([200, 403])("waits a minute after a secondary limit without a time (HTTP %i)", async (status) => {
    const message = "You have exceeded a secondary rate limit.";
    const { client } = setUp(Response.json(status === 200 ? { errors: [{ message }] } : { message }, { status }));
    const error = await failure(client.query("q", {}));
    expect(error.code).toBe("rate_limit");
    expect(secondsFromNow(error.retryAt)).toBe(60);
  });

  it("doesn't take other 403 answers for a rate limit", async () => {
    const { client } = setUp(Response.json({ message: "Forbidden" }, { status: 403 }));
    expect((await failure(client.query("q", {}))).code).toBe("unknown");
  });

  it("retries gateway errors with smaller pages and backoff", async () => {
    const { client, requests, sleep } = setUp(new Response("<html>", { status: 502 }), new TypeError("socket"), Response.json(ok));
    expect((await client.query("q", { first: 20 })).first).toBe(5);
    expect(requests.map(({ first }) => first)).toEqual([20, 10, 5]);
    expect(sleep.mock.calls).toEqual([[1500], [3000]]);
  });

  it("gives up after three tries", async () => {
    const { client, requests } = setUp(...[502, 503, 504].map((status) => new Response("", { status })));
    expect((await failure(client.query("q", {}))).code).toBe("github_unavailable");
    expect(requests).toHaveLength(3);
  });

  it("retries a timeout that GitHub reports with HTTP 200", async () => {
    const timeout = { data: null, errors: [{ message: "Something went wrong while executing your query. This may be the result of a timeout." }] };
    const { client } = setUp(Response.json(timeout), Response.json(ok));
    expect((await client.query("q", { first: 20 })).first).toBe(10);
  });

  it("keeps partial data and its errors", async () => {
    const errors = [{ type: "FORBIDDEN", message: "SAML", path: ["search", "nodes", 0] }];
    const { client } = setUp(Response.json({ ...ok, errors }));
    expect(await client.query("q", {})).toEqual({ ...ok, errors, first: null });
  });

  it("reports an invalid query as unknown", async () => {
    const { client } = setUp(Response.json({ errors: [{ message: "Field 'x' doesn't exist" }] }));
    expect((await failure(client.query("q", {}))).code).toBe("unknown");
  });
});
