import type { GitHubClient, GraphQLError } from "@/lib/github/client";
import type { NodesResult, SearchResult } from "@/lib/github/types";

/** GitHub returns at most this many results for one search, whatever its count says. */
const SEARCH_LIMIT = 1_000;
/** Before GitHub existed, so no PR or issue is older. */
const EARLIEST = Date.UTC(2007, 9, 1);
const DAY_MS = 86_400_000;

interface SearchPage<T> {
  nodes: T[];
  /** Results that GitHub counted but didn't return, or returned with parts missing. */
  incomplete: number;
}

interface SearchOptions {
  query: string;
  search: string;
  pageSize: number;
  /** A smaller first page gets the newest results on screen sooner. */
  firstPageSize?: number;
}

/** Limits on `created`, in whole seconds, both inclusive. */
interface CreatedRange {
  from: number;
  to: number;
}

/** Which entries of a list the errors are about. */
function failedIndexes(errors: GraphQLError[], prefix: string[]): Set<number> {
  const indexes = new Set<number>();
  for (const { path } of errors) {
    const index = path?.[prefix.length];
    if (typeof index === "number" && prefix.every((part, position) => path?.[position] === part)) indexes.add(index);
  }
  return indexes;
}

const seconds = (ms: number) => Math.floor(ms / 1000) * 1000;
const isoSeconds = (ms: number) => new Date(ms).toISOString().replace(".000Z", "Z");

/**
 * Every result of a search, page by page, most recently updated first. An item that is
 * updated meanwhile moves to the front, so pages can repeat items but never skip one.
 * A search over GitHub's limit is split by creation date, newest part first, until each
 * part fits; anything that still can't be read is counted.
 */
export async function* searchAll<T>(
  client: GitHubClient,
  options: SearchOptions,
  range: CreatedRange | null = null,
): AsyncGenerator<SearchPage<T>> {
  const search = range
    ? `${options.search} created:${isoSeconds(range.from)}..${isoSeconds(range.to)}`
    : options.search;
  let first = options.firstPageSize ?? options.pageSize;
  let maxPageSize = options.pageSize;
  let after: string | null = null;
  let received = 0;

  for (;;) {
    const result: Awaited<ReturnType<typeof client.query<SearchResult<T>>>> = await client.query<SearchResult<T>>(
      options.query,
      { search: `${search} sort:updated-desc`, first, after },
    );
    const { issueCount, pageInfo, nodes } = result.data.search;

    if (after === null && issueCount > SEARCH_LIMIT) {
      const { from, to } = range ?? { from: EARLIEST, to: seconds(Date.now() + DAY_MS) };
      if (from < to) {
        const middle = seconds((from + to) / 2);
        yield* searchAll<T>(client, options, { from: middle + 1000, to });
        yield* searchAll<T>(client, { ...options, firstPageSize: undefined }, { from, to: middle });
        return;
      }
    }

    // Stay with a page size that GitHub managed, instead of timing out again on every page.
    if (result.first !== null && result.first < first) maxPageSize = result.first;
    first = maxPageSize;
    const entries = nodes ?? [];
    received += entries.length;
    const failed = failedIndexes(result.errors, ["search", "nodes"]);
    entries.forEach((node, index) => {
      if (node === null) failed.add(index);
    });
    const isLastPage = !pageInfo.hasNextPage || !pageInfo.endCursor || pageInfo.endCursor === after;
    const missing = isLastPage ? Math.max(0, issueCount - received) : 0;
    yield { nodes: entries.filter((node) => node !== null), incomplete: failed.size + missing };
    if (isLastPage) return;
    after = pageInfo.endCursor;
  }
}

export interface LookupResult<T> {
  found: T[];
  /** GitHub says these don't exist (any more), or not for the public. */
  gone: string[];
  /** Neither found nor gone: access was refused, or something failed. Says nothing about the item. */
  inconclusive: number;
}

/** Looks nodes up by id, in batches. */
export async function* lookUp<T extends { id: string }>(
  client: GitHubClient,
  query: string,
  ids: string[],
  batchSize: number,
): AsyncGenerator<LookupResult<T>> {
  for (let start = 0; start < ids.length; start += batchSize) {
    const batch = ids.slice(start, start + batchSize);
    const { data, errors } = await client.query<NodesResult<T>>(query, { ids: batch });
    const result: LookupResult<T> = { found: [], gone: [], inconclusive: 0 };
    const refused = failedIndexes(errors.filter(({ type }) => type !== "NOT_FOUND"), ["nodes"]);
    // Without a path, an error could be about any of them.
    const hasUnplacedError = errors.some(({ type, path }) => type !== "NOT_FOUND" && typeof path?.[1] !== "number");
    batch.forEach((id, index) => {
      const node = data.nodes[index];
      if (node) {
        result.found.push(node);
        // Moved to a new id: the old one won't come back.
        if (node.id !== id) result.gone.push(id);
      } else if (refused.has(index) || hasUnplacedError) result.inconclusive++;
      else result.gone.push(id);
    });
    yield result;
  }
}
