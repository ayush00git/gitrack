import type {
  IssueQuery,
  IssueState,
  ItemQuery,
  ItemSort,
  PullRequestQuery,
  PullRequestState,
  RepoQuery,
  RepoSort,
} from "@/types/domain";

/** List filters as readable search params. Pages and API routes share these parsers. */

export const MAX_SEARCH_LENGTH = 200;

export const PULL_REQUEST_STATES = ["OPEN", "MERGED", "CLOSED"] as const satisfies readonly PullRequestState[];
export const ISSUE_STATES = ["OPEN", "CLOSED"] as const satisfies readonly IssueState[];

const ITEM_SORTS = ["updated-desc", "updated-asc", "created-desc", "created-asc"] as const satisfies readonly ItemSort[];
const REPO_SORTS = ["activity-desc", "name-asc", "open-desc", "merged-desc"] as const satisfies readonly RepoSort[];

const DEFAULT_STATE = "OPEN";
const DEFAULT_ITEM_SORT: ItemSort = "updated-desc";
const DEFAULT_REPO_SORT: RepoSort = "activity-desc";

/** What a Next.js page receives as searchParams. */
export type PageSearchParams = Record<string, string | string[] | undefined>;

export function toUrlSearchParams(params: PageSearchParams): URLSearchParams {
  const result = new URLSearchParams();
  for (const [name, value] of Object.entries(params)) {
    for (const item of Array.isArray(value) ? value : [value]) {
      if (item !== undefined) result.append(name, item);
    }
  }
  return result;
}

/** A repeated param is ambiguous, so it counts as missing. */
function single(params: URLSearchParams, name: string): string | undefined {
  const values = params.getAll(name);
  return values.length === 1 ? values[0] : undefined;
}

function oneOf<T extends string>(allowed: readonly T[], value: string | undefined, fallback: T): T {
  return allowed.find((item) => item === value) ?? fallback;
}

export function normalizeSearch(text: string | undefined): string | undefined {
  // Control characters go too: Postgres rejects NUL in text.
  const cleaned = (text ?? "").replace(/\p{Cc}+/gu, " ").trim();
  // Spread cuts between code points, so an emoji is never halved.
  return [...cleaned].slice(0, MAX_SEARCH_LENGTH).join("").trim() || undefined;
}

function parseRepo(value: string | undefined): string | undefined {
  const repo = value?.trim();
  return repo && repo.length <= 150 && /^[\w.-]+\/[\w.-]+$/.test(repo) ? repo : undefined;
}

function parsePage(value: string | undefined): number {
  return value && /^[1-9]\d{0,5}$/.test(value) ? Number(value) : 1;
}

function parseItemQuery<State extends string>(
  params: URLSearchParams,
  states: readonly State[],
  defaultState: State,
): ItemQuery<State> {
  return {
    state: oneOf(states, single(params, "state")?.toUpperCase(), defaultState),
    search: normalizeSearch(single(params, "q")),
    repo: parseRepo(single(params, "repo")),
    sort: oneOf(ITEM_SORTS, single(params, "sort"), DEFAULT_ITEM_SORT),
    page: parsePage(single(params, "page")),
  };
}

export function parsePullRequestQuery(params: URLSearchParams): PullRequestQuery {
  return parseItemQuery(params, PULL_REQUEST_STATES, DEFAULT_STATE);
}

export function parseIssueQuery(params: URLSearchParams): IssueQuery {
  return parseItemQuery(params, ISSUE_STATES, DEFAULT_STATE);
}

export function parseRepoQuery(params: URLSearchParams): RepoQuery {
  return {
    search: normalizeSearch(single(params, "q")),
    sort: oneOf(REPO_SORTS, single(params, "sort"), DEFAULT_REPO_SORT),
    page: parsePage(single(params, "page")),
  };
}

/** "?state=merged&repo=owner/name", or "" when everything is at its default. */
export function toQueryString(query: PullRequestQuery | IssueQuery | RepoQuery): string {
  const params = new URLSearchParams();
  if ("state" in query) {
    if (query.state !== DEFAULT_STATE) params.set("state", query.state.toLowerCase());
    if (query.repo) params.set("repo", query.repo);
  }
  if (query.search) params.set("q", query.search);
  const defaultSort = "state" in query ? DEFAULT_ITEM_SORT : DEFAULT_REPO_SORT;
  if (query.sort !== defaultSort) params.set("sort", query.sort);
  if (query.page !== 1) params.set("page", String(query.page));
  // A slash is legal in a query string, and repo=owner/name is easier to read.
  const text = params.toString().replaceAll("%2F", "/");
  return text && `?${text}`;
}

/** Applies a change. Anything but a page change goes back to page 1. */
export function changeQuery<Query extends { page: number }>(query: Query, change: Partial<Query>): Query {
  return { ...query, page: 1, ...change };
}
