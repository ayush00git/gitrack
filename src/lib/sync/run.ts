import "server-only";
import { eq } from "drizzle-orm";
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
import { toIssueRow, toOpenPullRequestRow, toPullRequestRow, toRepoRow, type PullRequestRow } from "./mapping";
import { lookUp, searchAll } from "./search";
import {
  countNewlyUnavailable,
  countOpenIssues,
  listOpenItemIds,
  listRepoIds,
  markUnavailable,
  upsertIssues,
  upsertPullRequests,
  upsertRepos,
} from "./store";
import type { Database } from "@/db/client";
import { issues, pullRequests, repos, users } from "@/db/schema";
import { createGitHubClient, type GitHubClient } from "@/lib/github/client";
import { GitHubError } from "@/lib/github/errors";
import * as queries from "@/lib/github/queries";
import { getAccessToken } from "@/lib/github/tokens";
import type {
  CountsResult,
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

/** Updates every repo's name and archived flag, and finds the ones that are gone. */
async function refreshRepos(context: SyncContext) {
  const { db, client, run } = context;
  const ids = await listRepoIds(db, run.userId);
  for await (const { found, gone, inconclusive } of lookUp<RepoNode>(client, queries.REPOS_BY_ID_QUERY, ids, LOOKUP_BATCH_SIZE)) {
    context.incomplete += inconclusive;
    await writeWithLease(db, run, async (tx) => {
      await upsertRepos(tx, run.userId, found.map(toRepoRow));
      await markUnavailable(tx, repos, run.userId, gone);
    });
  }
}

/** PRs we hold as open that the open search left out were closed, deleted or hidden, or the search lags. */
async function checkMissingPullRequests(context: SyncContext, seen: ReadonlySet<string>) {
  const { db, client, run, viewerId } = context;
  const ids = await listOpenItemIds(db, pullRequests, run, seen);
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
async function checkOpenIssues(context: SyncContext, openOnGitHub: number) {
  const { db, client, run } = context;
  if ((await countOpenIssues(db, run)) === openOnGitHub) return;
  const ids = await listOpenItemIds(db, issues, run);
  for await (const { found, gone, inconclusive } of lookUp<IssueNode>(client, queries.ISSUES_BY_ID_QUERY, ids, PAGE_SIZE)) {
    context.incomplete += inconclusive;
    await saveIssues(context, found);
    await writeWithLease(db, run, (tx) => markUnavailable(tx, issues, run.userId, gone));
  }
}

async function importEverything(context: SyncContext, login: string) {
  const { db, client, run, viewerId } = context;
  const since = run.syncedThrough && new Date(run.syncedThrough.getTime() - OVERLAP_MS);
  // Open PRs are always fetched in full: checks and conflicts change without touching updatedAt.
  const updatedSince = (date: Date | null) => (date ? ` updated:>=${date.toISOString().slice(0, 19)}Z` : "");
  const limit = updatedSince(run.historySince);
  const changed = since ? updatedSince(since) : limit;
  const openPulls = `author:${login} is:pr is:public is:open${limit}`;
  const closedPulls = `author:${login} is:pr is:public is:closed${changed}`;
  const allIssues = `author:${login} is:issue is:public${changed}`;
  const openIssues = `author:${login} is:issue is:public is:open${limit}`;

  const isFullImport = since === null;
  const seen = new Set<string>();
  let openIssuesOnGitHub = 0;

  async function fetchTotals() {
    const { data: counts } = await client.query<CountsResult>(queries.COUNTS_QUERY, {
      openPulls,
      closedPulls,
      issues: allIssues,
      openIssues,
    });
    openIssuesOnGitHub = counts.openIssues.issueCount;
    const progressTotal = counts.openPulls.issueCount + counts.closedPulls.issueCount + counts.issues.issueCount;
    await writeWithLease(db, run, null, { progressTotal });
  }

  async function fetchPages<T>(
    query: string,
    search: string,
    pageSize: number,
    firstPageSize: number,
    save: (nodes: T[]) => Promise<void>,
  ) {
    const options = { query, search, pageSize, firstPageSize: isFullImport ? firstPageSize : undefined };
    for await (const { nodes, incomplete } of searchAll<T>(client, options)) {
      context.incomplete += incomplete;
      await save(nodes);
      if (context.isStopped) return;
    }
  }

  // All at once, so the newest of everything is there within seconds. A PR that closes
  // in between can be missed by both searches; the next sync covers this period again.
  await allOrStop(context, [
    fetchTotals(),
    fetchPages<OpenPullRequestNode>(queries.OPEN_PULL_REQUESTS_QUERY, openPulls, OPEN_PAGE_SIZE, 8, async (nodes) => {
      for (const { id } of nodes) seen.add(id);
      await savePullRequests(context, nodes, (node) => toOpenPullRequestRow(node, viewerId), nodes.length);
    }),
    fetchPages<PullRequestNode>(queries.PULL_REQUESTS_QUERY, closedPulls, PAGE_SIZE, 25, (nodes) =>
      savePullRequests(context, nodes, toPullRequestRow, nodes.length),
    ),
    fetchPages<IssueNode>(queries.ISSUES_QUERY, allIssues, PAGE_SIZE, 25, (nodes) =>
      saveIssues(context, nodes, nodes.length),
    ),
  ]);

  await enterPhase(db, run, "finishing");
  // Repos first, so that the items of a deleted repo aren't looked up one by one.
  await refreshRepos(context);
  await checkMissingPullRequests(context, seen);
  await checkOpenIssues(context, openIssuesOnGitHub);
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
    const context: SyncContext = { db, client, run, viewerId, incomplete: 0, isStopped: false };
    await importEverything(context, login);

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
