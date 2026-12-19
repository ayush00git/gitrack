import "server-only";
import { and, eq, getTableColumns, gte, inArray, isNull, notInArray, or, count, sql, type SQL } from "drizzle-orm";
import type { PgTable } from "drizzle-orm/pg-core";
import type { SyncRun, Transaction } from "./lease";
import type { IssueRow, PullRequestRow, RepoRow } from "./mapping";
import type { Database } from "@/db/client";
import { issues, pullRequests, repos } from "@/db/schema";

const IDENTITY = new Set(["userId", "githubId"]);

/** SET clauses that take every column of the inserted row, except the key and those in `keep`. */
function overwrite(table: PgTable, keep: string[] = []): Record<string, SQL> {
  return Object.fromEntries(
    Object.entries(getTableColumns(table))
      .filter(([key]) => !IDENTITY.has(key) && !keep.includes(key))
      .map(([key, column]) => [key, sql`excluded.${sql.identifier(column.name)}`]),
  );
}

/** PostgreSQL refuses to upsert the same row twice in one statement. */
function uniqueById<T extends { githubId: string }>(rows: T[]): T[] {
  return [...new Map(rows.map((row) => [row.githubId, row])).values()];
}

/** Set by the user and by finished syncs, never by what GitHub returns. */
const OWN_REPO_COLUMNS = ["isSelected", "syncedThrough", "isHiddenOnCard"];
const LAST_MERGED_COLUMNS = ["lastMergedNumber", "lastMergedTitle", "lastMergedUrl", "lastMergedAt"];
const TOTAL_COLUMNS = [
  "openPulls",
  "mergedPulls",
  "closedPulls",
  "openIssues",
  "closedIssues",
  "lastContributionAt",
  ...LAST_MERGED_COLUMNS,
];

/** With totals, when the rows come from the scan of all contributions. */
export async function upsertRepos(tx: Transaction, userId: string, rows: RepoRow[], withTotals = false): Promise<void> {
  if (rows.length === 0) return;
  const keep = withTotals ? OWN_REPO_COLUMNS : [...OWN_REPO_COLUMNS, ...TOTAL_COLUMNS];
  await tx
    .insert(repos)
    .values(uniqueById(rows).map((row) => ({ ...row, userId })))
    .onConflictDoUpdate({ target: [repos.userId, repos.githubId], set: overwrite(repos, keep) });
}

export async function upsertPullRequests(tx: Transaction, userId: string, rows: PullRequestRow[]): Promise<void> {
  const unique = uniqueById(rows);
  const withReviewState = unique.filter((row) => row.reviewState !== undefined);
  const withoutReviewState = unique.filter((row) => row.reviewState === undefined);
  for (const [batch, keep] of [[withReviewState, []], [withoutReviewState, ["reviewState"]]] as const) {
    if (batch.length === 0) continue;
    await tx
      .insert(pullRequests)
      .values(batch.map((row) => ({ ...row, userId })))
      .onConflictDoUpdate({
        target: [pullRequests.userId, pullRequests.githubId],
        set: overwrite(pullRequests, [...keep]),
      });
  }
}

export async function upsertIssues(tx: Transaction, userId: string, rows: IssueRow[]): Promise<void> {
  if (rows.length === 0) return;
  await tx
    .insert(issues)
    .values(uniqueById(rows).map((row) => ({ ...row, userId })))
    .onConflictDoUpdate({ target: [issues.userId, issues.githubId], set: overwrite(issues) });
}

type ItemTable = typeof pullRequests | typeof issues;
type MarkableTable = ItemTable | typeof repos;

/** Keeps the date of the first time GitHub stopped returning them. */
export async function markUnavailable(tx: Transaction, table: MarkableTable, userId: string, ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  await tx
    .update(table)
    .set({ unavailableAt: sql`now()` })
    .where(and(eq(table.userId, userId), inArray(table.githubId, ids), isNull(table.unavailableAt)));
}

/** Repos a complete scan no longer found anything in. */
export async function clearOtherTotals(tx: Transaction, userId: string, foundIds: string[]): Promise<void> {
  await tx
    .update(repos)
    .set({
      openPulls: 0,
      mergedPulls: 0,
      closedPulls: 0,
      openIssues: 0,
      closedIssues: 0,
      lastContributionAt: null,
      lastMergedNumber: null,
      lastMergedTitle: null,
      lastMergedUrl: null,
      lastMergedAt: null,
    })
    .where(and(eq(repos.userId, userId), foundIds.length > 0 ? notInArray(repos.githubId, foundIds) : undefined));
}

export interface SelectedRepo {
  id: string;
  name: string;
  syncedThrough: Date | null;
  isUnavailable: boolean;
}

export async function listSelectedRepos(db: Database, userId: string): Promise<SelectedRepo[]> {
  const rows = await db
    .select({
      id: repos.githubId,
      name: repos.nameWithOwner,
      syncedThrough: repos.syncedThrough,
      unavailableAt: repos.unavailableAt,
    })
    .from(repos)
    .where(and(eq(repos.userId, userId), eq(repos.isSelected, true)))
    .orderBy(repos.githubId);
  return rows.map(({ unavailableAt, ...repo }) => ({ ...repo, isUnavailable: unavailableAt !== null }));
}

/** Not for repos that were deselected meanwhile: choosing those again starts over. */
export async function markSynced(tx: Transaction, run: SyncRun, repoIds: string[]): Promise<void> {
  await tx
    .update(repos)
    .set({ syncedThrough: run.startedAt })
    .where(and(eq(repos.userId, run.userId), eq(repos.isSelected, true), inArray(repos.githubId, repoIds)));
}

/** Older items aren't part of the sync. The search left them out too. */
const isInHistory = (table: ItemTable, { historySince }: SyncRun) =>
  historySince ? gte(table.updatedAt, historySince) : undefined;

/** Items we hold as open in these repos, leaving out `seen`, the ones GitHub just returned. */
export async function listOpenItemIds(
  db: Database,
  table: ItemTable,
  run: SyncRun,
  repoIds: string[],
  seen: ReadonlySet<string> = new Set(),
): Promise<string[]> {
  const rows = await db
    .select({ id: table.githubId })
    .from(table)
    .where(
      and(
        eq(table.userId, run.userId),
        inArray(table.repoGithubId, repoIds),
        isInHistory(table, run),
        eq(table.state, "OPEN"),
      ),
    );
  return rows.map(({ id }) => id).filter((id) => !seen.has(id));
}

/** Open issues as the search index would count them. */
export async function countOpenIssues(db: Database, run: SyncRun, repoIds: string[]): Promise<number> {
  const [row] = await db
    .select({ total: count() })
    .from(issues)
    .where(
      and(
        eq(issues.userId, run.userId),
        inArray(issues.repoGithubId, repoIds),
        isInHistory(issues, run),
        eq(issues.state, "OPEN"),
        isNull(issues.unavailableAt),
      ),
    );
  return row?.total ?? 0;
}

/** PRs and issues that GitHub stopped returning during this run, themselves or with their repo. */
export async function countNewlyUnavailable(db: Database, run: SyncRun): Promise<number> {
  let total = 0;
  for (const table of [pullRequests, issues]) {
    const [row] = await db
      .select({ total: count() })
      .from(table)
      .innerJoin(repos, and(eq(repos.userId, table.userId), eq(repos.githubId, table.repoGithubId)))
      .where(
        and(
          eq(table.userId, run.userId),
          eq(repos.isSelected, true),
          or(gte(table.unavailableAt, run.startedAt), gte(repos.unavailableAt, run.startedAt)),
        ),
      );
    total += row?.total ?? 0;
  }
  return total;
}
