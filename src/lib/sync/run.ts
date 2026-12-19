import "server-only";
import { eq, sql } from "drizzle-orm";
import { HISTORY_MONTHS } from "./constants";
import { MERGES } from "@/lib/card/snippet";
import {
  addProgress,
  enterPhase,
  failRun,
  finishRun,
  LeaseLostError,
  startHeartbeat,
  writeWithLease,
  type SyncRun,
} from "./lease";
import { toIssueRow, toOpenPullRequestRow, toPullRequestRow, toRepoRow, type PullRequestRow, type RepoRow, type RepoTotals } from "./mapping";
import { lookUp, searchAll } from "./search";
import {
  clearOtherTotals,
  countNewlyUnavailable,
  countOpenIssues,
  listOpenItemIds,
  listSelectedRepos,
  markSynced,
  markUnavailable,
  upsertIssues,
  upsertPullRequests,
  upsertRepos,
  type SelectedRepo,
} from "./store";
import type { Database } from "@/db/client";
import { issues, pullRequests, repos, users } from "@/db/schema";
import { createGitHubClient, type GitHubClient } from "@/lib/github/client";
import { GitHubError } from "@/lib/github/errors";
import * as queries from "@/lib/github/queries";
import { getAccessToken } from "@/lib/github/tokens";
import type {
  CountsResult,
  DiscoveredNode,
  HistoryCountsResult,
  IssueNode,
  OpenPullRequestNode,
  PullRequestNode,
  RepoNode,
  ViewerResult,
} from "@/lib/github/types";
import type { SyncWarning } from "@/types/domain";

/** Open PRs ask for far more per item, and GitHub gives up on a query after ten seconds. */
const OPEN_PAGE_SIZE = 20;
const PAGE_SIZE = 50;
const LOOKUP_BATCH_SIZE = 100;
const DISCOVERY_PAGE_SIZE = 100;
/** Keeps the search text well within what GitHub accepts. */
const REPOS_PER_SEARCH = 20;
/** Covers clock differences and the time GitHub's search index needs to catch up. */
const OVERLAP_MS = 10 * 60_000;

export interface SyncDependencies {
  fetch?: typeof fetch;
  sleep?: (ms: number) => Promise<unknown>;
}

interface SyncContext {
  db: Database;
  client: GitHubClient;
  run: SyncRun;
  viewerId: number;
  /** Items GitHub returned incomplete, or not at all. */
  incomplete: number;
  /** Items to fetch, as far as known. */
  total: number;
  /** One of the parallel fetches failed, so the others should end after their current page. */
  isStopped: boolean;
}

/** Waits for all tasks to end, even after one fails, so nothing keeps running behind a failed sync. */
async function allOrStop(context: SyncContext, tasks: Promise<void>[]): Promise<void> {
  const results = await Promise.allSettled(
    tasks.map((task) =>
      task.catch((error: unknown) => {
        context.isStopped = true;
        throw error;
      }),
    ),
  );
  const failures = results.filter((result) => result.status === "rejected").map(({ reason }) => reason as unknown);
  if (failures.length === 0) return;
  // A lost lease explains every other failure. After that, GitHub's answer says more than ours.
  throw (
    failures.find((error) => error instanceof LeaseLostError) ??
    failures.find((error) => error instanceof GitHubError) ??
    failures[0]
  );
}

/** Logins can be renamed, so the search always uses the current one. */
async function refreshViewer({ db, client, run }: Pick<SyncContext, "db" | "client" | "run">) {
  const { data } = await client.query<ViewerResult>(queries.VIEWER_QUERY, {});
  const { databaseId, login, name, avatarUrl } = data.viewer;
  const [user] = await db.select({ githubId: users.githubId }).from(users).where(eq(users.id, run.userId));
  if (!user) throw new LeaseLostError();
  if (databaseId !== user.githubId) throw new GitHubError("auth", "The token belongs to another GitHub account.");
  await writeWithLease(db, run, async (tx) => {
    await tx.update(users).set({ login, name, avatarUrl }).where(eq(users.id, run.userId));
  });
  return { viewerId: user.githubId, login };
}

async function savePullRequests<T extends PullRequestNode>(
  context: SyncContext,
  nodes: T[],
  toRow: (node: T) => PullRequestRow,
  progress = 0,
) {
  const { db, run } = context;
  await writeWithLease(
    db,
    run,
    async (tx) => {
      await upsertRepos(tx, run.userId, nodes.map(({ repository }) => toRepoRow(repository)));
      await upsertPullRequests(tx, run.userId, nodes.map(toRow));
    },
    addProgress(progress),
  );
}

async function saveIssues(context: SyncContext, nodes: IssueNode[], progress = 0) {
  const { db, run } = context;
  await writeWithLease(
    db,
    run,
    async (tx) => {
      await upsertRepos(tx, run.userId, nodes.map(({ repository }) => toRepoRow(repository)));
      await upsertIssues(tx, run.userId, nodes.map(toIssueRow));
    },
    addProgress(progress),
  );
}

/** Updates these repos' names and archived flags, and finds the ones that are gone. */
async function refreshRepos(context: SyncContext, ids: string[]) {
  const { db, client, run } = context;
  for await (const { found, gone, inconclusive } of lookUp<RepoNode>(client, queries.REPOS_BY_ID_QUERY, ids, LOOKUP_BATCH_SIZE)) {
    context.incomplete += inconclusive;
    await writeWithLease(db, run, async (tx) => {
      await upsertRepos(tx, run.userId, found.map(toRepoRow));
      await markUnavailable(tx, repos, run.userId, gone);
    });
  }
}

/** PRs we hold as open that the open search left out were closed, deleted or hidden, or the search lags. */
async function checkMissingPullRequests(context: SyncContext, repoIds: string[], seen: ReadonlySet<string>) {
  const { db, client, run, viewerId } = context;
  const ids = await listOpenItemIds(db, pullRequests, run, repoIds, seen);
  const batches = lookUp<OpenPullRequestNode>(client, queries.PULL_REQUESTS_BY_ID_QUERY, ids, OPEN_PAGE_SIZE);
  for await (const { found, gone, inconclusive } of batches) {
    context.incomplete += inconclusive;
    await savePullRequests(context, found, (node) => toOpenPullRequestRow(node, viewerId));
    await writeWithLease(db, run, (tx) => markUnavailable(tx, pullRequests, run.userId, gone));
  }
}

/**
 * Changed issues were already fetched, so if we hold as many open issues as GitHub
 * counts, they are the same ones. Only a difference is worth looking each one up.
 */
async function checkOpenIssues(context: SyncContext, repoIds: string[], openOnGitHub: number) {
  const { db, client, run } = context;
  if ((await countOpenIssues(db, run, repoIds)) === openOnGitHub) return;
  const ids = await listOpenItemIds(db, issues, run, repoIds);
  for await (const { found, gone, inconclusive } of lookUp<IssueNode>(client, queries.ISSUES_BY_ID_QUERY, ids, PAGE_SIZE)) {
    context.incomplete += inconclusive;
    await saveIssues(context, found);
    await writeWithLease(db, run, (tx) => markUnavailable(tx, issues, run.userId, gone));
  }
}

const isoSeconds = (date: Date) => `${date.toISOString().slice(0, 19)}Z`;
const updatedSince = (date: Date | null) => (date ? ` updated:>=${isoSeconds(date)}` : "");

/** Search terms for the user's public items in some repos. GitHub joins several repo: terms with OR. */
function searchScopes(login: string, names: string[]): string[] {
  const scopes: string[] = [];
  for (let start = 0; start < names.length; start += REPOS_PER_SEARCH) {
    const batch = names.slice(start, start + REPOS_PER_SEARCH);
    scopes.push([`author:${login} is:public`, ...batch.map((name) => `repo:${name}`)].join(" "));
  }
  return scopes;
}

async function fetchPages<T>(
  context: SyncContext,
  options: { query: string; search: string; pageSize: number; firstPageSize?: number },
  save: (nodes: T[]) => Promise<void>,
) {
  for await (const { nodes, incomplete } of searchAll<T>(context.client, options)) {
    context.incomplete += incomplete;
    await save(nodes);
    if (context.isStopped) return;
  }
}

/** Open PRs, finished PRs and issues side by side, so the newest of each is there first. */
async function fetchItems(
  context: SyncContext,
  searches: { openPulls: string; closedPulls: string; issues: string },
  isFullImport: boolean,
  seen: Set<string>,
) {
  const first = (size: number) => (isFullImport ? size : undefined);
  await allOrStop(context, [
    fetchPages<OpenPullRequestNode>(
      context,
      { query: queries.OPEN_PULL_REQUESTS_QUERY, search: searches.openPulls, pageSize: OPEN_PAGE_SIZE, firstPageSize: first(8) },
      async (nodes) => {
        for (const { id } of nodes) seen.add(id);
        await savePullRequests(context, nodes, (node) => toOpenPullRequestRow(node, context.viewerId), nodes.length);
      },
    ),
    fetchPages<PullRequestNode>(
      context,
      { query: queries.PULL_REQUESTS_QUERY, search: searches.closedPulls, pageSize: PAGE_SIZE, firstPageSize: first(25) },
      (nodes) => savePullRequests(context, nodes, toPullRequestRow, nodes.length),
    ),
    fetchPages<IssueNode>(
      context,
      { query: queries.ISSUES_QUERY, search: searches.issues, pageSize: PAGE_SIZE, firstPageSize: first(25) },
      (nodes) => saveIssues(context, nodes, nodes.length),
    ),
  ]);
}

/**
 * Brings these repos up to date: with everything since the history limit when `since` is
 * null, or else with all open PRs, whose checks and conflicts change without touching
 * updatedAt, and whatever else changed. A PR that closes in between can be missed by both
 * searches; the next sync covers this period again.
 */
async function importRepos(context: SyncContext, login: string, selected: SelectedRepo[], since: Date | null) {
  if (selected.length === 0) return;
  const { db, client, run } = context;
  const limit = updatedSince(run.historySince);
  const changed = since ? updatedSince(since) : limit;
  const batches = searchScopes(login, selected.map(({ name }) => name)).map((scope) => ({
    openPulls: `${scope} is:pr is:open${limit}`,
    closedPulls: `${scope} is:pr is:closed${changed}`,
    issues: `${scope} is:issue${changed}`,
    openIssues: `${scope} is:issue is:open${limit}`,
  }));

  const seen = new Set<string>();
  let openIssuesOnGitHub = 0;

  async function fetchTotals() {
    const results = await Promise.all(batches.map((batch) => client.query<CountsResult>(queries.COUNTS_QUERY, batch)));
    for (const { data } of results) {
      openIssuesOnGitHub += data.openIssues.issueCount;
      context.total += data.openPulls.issueCount + data.closedPulls.issueCount + data.issues.issueCount;
    }
    await writeWithLease(db, run, null, { progressTotal: context.total });
  }

  async function fetchBatches() {
    for (const batch of batches) {
      if (context.isStopped) return;
      await fetchItems(context, batch, since === null, seen);
    }
  }

  await allOrStop(context, [fetchTotals(), fetchBatches()]);
  const repoIds = selected.map(({ id }) => id);
  await checkMissingPullRequests(context, repoIds, seen);
  await checkOpenIssues(context, repoIds, openIssuesOnGitHub);
}

/** Syncs the chosen repos. Returns the ids of those now up to date. */
async function syncSelected(context: SyncContext, login: string, selected: SelectedRepo[]): Promise<string[]> {
  const { db, run } = context;
  // Renamed repos can't be searched by their old name, so check the names first.
  const toCheck = selected.filter(({ syncedThrough, isUnavailable }) => syncedThrough !== null || isUnavailable);
  await refreshRepos(context, toCheck.map(({ id }) => id));
  const ids = new Set(selected.map(({ id }) => id));
  const available = (await listSelectedRepos(db, run.userId)).filter(({ id, isUnavailable }) => ids.has(id) && !isUnavailable);

  // Newly chosen ones first: that is what the user is waiting for.
  await importRepos(context, login, available.filter(({ syncedThrough }) => !syncedThrough), null);
  const known = available.filter(({ syncedThrough }) => syncedThrough);
  const oldest = Math.min(...known.map(({ syncedThrough }) => syncedThrough!.getTime()));
  await importRepos(context, login, known, known.length > 0 ? new Date(oldest - OVERLAP_MS) : null);

  const done = available.map(({ id }) => id);
  if (done.length > 0) await writeWithLease(db, run, (tx) => markSynced(tx, run, done));
  return selected.map(({ id }) => id);
}

const monthsBefore = (date: Date, months: number) => {
  const result = new Date(date);
  result.setUTCMonth(result.getUTCMonth() - months);
  return result;
};

/**
 * Fetches one more step back in time. A step without any items is extended until there are
 * some. The limit moves only at the end, so a step that fails leaves no gap behind.
 */
async function loadOlder(context: SyncContext, login: string) {
  const { db, client, run } = context;
  const until = run.historySince;
  if (!until) return;
  // Repos that still wait for their first import get it with the new limit.
  const synced = (await listSelectedRepos(db, run.userId)).filter((repo) => repo.syncedThrough && !repo.isUnavailable);
  const scopes = searchScopes(login, synced.map(({ name }) => name));

  let from: Date | null = monthsBefore(until, HISTORY_MONTHS);
  for (let months = HISTORY_MONTHS; ; months *= 2) {
    from = monthsBefore(until, months);
    const range = ` updated:${isoSeconds(from)}..${isoSeconds(until)}`;
    const older = ` updated:<${isoSeconds(from)}`;
    const results = await Promise.all(
      scopes.map((scope) =>
        client.query<HistoryCountsResult>(queries.HISTORY_COUNTS_QUERY, {
          pulls: `${scope} is:pr${range}`,
          issues: `${scope} is:issue${range}`,
          olderPulls: `${scope} is:pr${older}`,
          olderIssues: `${scope} is:issue${older}`,
        }),
      ),
    );
    let inRange = 0;
    let remaining = 0;
    for (const { data } of results) {
      inRange += data.pulls.issueCount + data.issues.issueCount;
      remaining += data.olderPulls.issueCount + data.olderIssues.issueCount;
    }
    if (inRange === 0 && remaining > 0) continue;

    context.total += inRange;
    await writeWithLease(db, run, null, { progressTotal: context.total });
    for (const scope of inRange > 0 ? scopes : []) {
      const searches = {
        openPulls: `${scope} is:pr is:open${range}`,
        closedPulls: `${scope} is:pr is:closed${range}`,
        issues: `${scope} is:issue${range}`,
      };
      await fetchItems(context, searches, true, new Set());
    }
    if (remaining === 0) from = null;
    break;
  }
  run.historySince = from;
  await writeWithLease(db, run, null, { historySince: from });
}

/** Lists every repo the user opened something in, with counts, from a light scan of all of it. */
async function discoverRepos(context: SyncContext, login: string) {
  const { db, run } = context;
  const found = new Map<string, RepoRow & RepoTotals>();
  const incompleteBefore = context.incomplete;

  function add(node: DiscoveredNode, kind: "pull" | "issue") {
    const updatedAt = new Date(node.updatedAt);
    const row = found.get(node.repository.id) ?? {
      ...toRepoRow(node.repository),
      openPulls: 0,
      mergedPulls: 0,
      closedPulls: 0,
      openIssues: 0,
      closedIssues: 0,
      lastContributionAt: updatedAt,
      recentMerges: [],
    };
    if (kind === "issue") row[node.state === "OPEN" ? "openIssues" : "closedIssues"]++;
    else row[node.state === "OPEN" ? "openPulls" : node.state === "MERGED" ? "mergedPulls" : "closedPulls"]++;
    const { mergedAt, number, title, url } = node;
    if (mergedAt && number !== undefined && title !== undefined && url !== undefined) {
      row.recentMerges = [...row.recentMerges, { number, title, url, mergedAt }]
        // GitHub's dates all have the same form, so they sort as text.
        .sort((a, b) => b.mergedAt.localeCompare(a.mergedAt))
        .slice(0, MERGES);
    }
    if (!row.lastContributionAt || updatedAt > row.lastContributionAt) row.lastContributionAt = updatedAt;
    found.set(node.repository.id, row);
  }

  const scan = (query: string, search: string, kind: "pull" | "issue") => {
    const counted = new Set<string>();
    return fetchPages<DiscoveredNode>(context, { query, search, pageSize: DISCOVERY_PAGE_SIZE }, async (nodes) => {
      // The search matches by login. Only the account id proves that the user opened it.
      const fresh = nodes.filter(({ id, author }) => author?.databaseId === context.viewerId && !counted.has(id));
      for (const node of fresh) {
        counted.add(node.id);
        add(node, kind);
      }
      // The first time, repos show up as they are found. Later, half-counted totals would only confuse.
      const touched = new Set(run.discoveredAt ? [] : fresh.map(({ repository }) => repository.id));
      const rows = [...touched].map((id) => ({ ...found.get(id)! }));
      await writeWithLease(db, run, (tx) => upsertRepos(tx, run.userId, rows, true), addProgress(nodes.length));
    });
  };

  await enterPhase(db, run, "discovering");
  await allOrStop(context, [
    scan(queries.DISCOVER_PULLS_QUERY, `author:${login} is:pr is:public`, "pull"),
    scan(queries.DISCOVER_ISSUES_QUERY, `author:${login} is:issue is:public`, "issue"),
  ]);
  const isComplete = context.incomplete === incompleteBefore;
  // What the scan couldn't read is about the picker, not about the chosen repos.
  context.incomplete = incompleteBefore;
  await writeWithLease(
    db,
    run,
    async (tx) => {
      await upsertRepos(tx, run.userId, [...found.values()], true);
      if (isComplete) await clearOtherTotals(tx, run.userId, [...found.keys()]);
    },
    { discoveredAt: sql`now()`, progressDone: sql`0` },
  );
}

/** Does what the run is for. Returns whether any items were fetched. */
async function perform(context: SyncContext, login: string): Promise<boolean> {
  const { db, run } = context;
  if (run.reason === "discover" || run.reason === "card" || !run.discoveredAt) await discoverRepos(context, login);

  let hasFetched = false;
  if (run.reason === "older") {
    await enterPhase(db, run, "older");
    await loadOlder(context, login);
    hasFetched = true;
  }

  const handled = new Set<string>();
  let coversAll = run.reason === "stale" || run.reason === "manual";
  for (;;) {
    // Looks again after each round: more repos may have been chosen while it ran.
    const selected = (await listSelectedRepos(db, run.userId)).filter(
      (repo) => !handled.has(repo.id) && (coversAll || (!repo.syncedThrough && !repo.isUnavailable)),
    );
    coversAll = false;
    if (selected.length === 0) return hasFetched;
    await enterPhase(db, run, "fetching");
    for (const id of await syncSelected(context, login, selected)) handled.add(id);
    hasFetched = true;
  }
}

/** Runs a sync that acquireLease() started. Never throws: the outcome is in sync_states. */
export async function runSync(db: Database, run: SyncRun, dependencies: SyncDependencies = {}): Promise<void> {
  const stopHeartbeat = startHeartbeat(db, run);
  try {
    // Refresh tokens work once, so parallel requests must share a renewal.
    let pendingToken: Promise<string> | null = null;
    const getToken = () =>
      (pendingToken ??= getAccessToken(db, run.userId, dependencies.fetch).finally(() => {
        pendingToken = null;
      }));
    const client = createGitHubClient({ ...dependencies, getToken });
    const { viewerId, login } = await refreshViewer({ db, client, run });
    const context: SyncContext = { db, client, run, viewerId, incomplete: 0, total: 0, isStopped: false };
    if (!(await perform(context, login))) return await finishRun(db, run, null);

    await enterPhase(db, run, "finishing");
    const unavailable = await countNewlyUnavailable(db, run);
    const warnings: SyncWarning[] = [];
    if (context.incomplete > 0) warnings.push({ code: "partial_data", count: context.incomplete });
    if (unavailable > 0) warnings.push({ code: "items_unavailable", count: unavailable });
    await finishRun(db, run, warnings);
  } catch (error) {
    await recordFailure(db, run, error);
  } finally {
    stopHeartbeat();
  }
}

async function recordFailure(db: Database, run: SyncRun, error: unknown): Promise<void> {
  if (error instanceof LeaseLostError) return;
  const failure = error instanceof GitHubError ? error : new GitHubError("unknown", "Unexpected error.");
  try {
    await failRun(db, run, failure);
  } catch (secondError) {
    // For example, the account was deleted while its sync was running.
    if (secondError instanceof LeaseLostError) return;
  }
  // Only our own messages are safe to log: a database error's message lists the query's parameters.
  const detail = error instanceof GitHubError ? error.message : error instanceof Error ? error.name : "";
  console.error("Sync failed:", failure.code, detail);
}
