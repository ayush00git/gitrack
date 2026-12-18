import "server-only";
import { and, eq, getTableColumns, gte, inArray, isNull, or, count, sql, type SQL } from "drizzle-orm";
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

export async function upsertRepos(tx: Transaction, userId: string, rows: RepoRow[]): Promise<void> {
  if (rows.length === 0) return;
  await tx
    .insert(repos)
    .values(uniqueById(rows).map((row) => ({ ...row, userId })))
    .onConflictDoUpdate({ target: [repos.userId, repos.githubId], set: overwrite(repos) });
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

export async function listRepoIds(db: Database, userId: string): Promise<string[]> {
  const rows = await db.select({ id: repos.githubId }).from(repos).where(eq(repos.userId, userId));
  return rows.map(({ id }) => id);
}

/** Older items aren't part of the sync. The search left them out too. */
const isInHistory = (table: ItemTable, { historySince }: SyncRun) =>
  historySince ? gte(table.updatedAt, historySince) : undefined;

/** Items we hold as open in repos that still exist, leaving out `seen`, the ones GitHub just returned. */
export async function listOpenItemIds(
  db: Database,
  table: ItemTable,
  run: SyncRun,
  seen: ReadonlySet<string> = new Set(),
): Promise<string[]> {
  const rows = await db
    .select({ id: table.githubId })
    .from(table)
    .innerJoin(repos, and(eq(repos.userId, table.userId), eq(repos.githubId, table.repoGithubId)))
    .where(
      and(
        eq(table.userId, run.userId),
        isInHistory(table, run),
        eq(table.state, "OPEN"),
        isNull(repos.unavailableAt),
      ),
    );
  return rows.map(({ id }) => id).filter((id) => !seen.has(id));
}

/** Open issues as the search index would count them. */
export async function countOpenIssues(db: Database, run: SyncRun): Promise<number> {
  const [row] = await db
    .select({ total: count() })
    .from(issues)
    .innerJoin(repos, and(eq(repos.userId, issues.userId), eq(repos.githubId, issues.repoGithubId)))
    .where(
      and(
        eq(issues.userId, run.userId),
        isInHistory(issues, run),
        eq(issues.state, "OPEN"),
        isNull(issues.unavailableAt),
        isNull(repos.unavailableAt),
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
          or(gte(table.unavailableAt, run.startedAt), gte(repos.unavailableAt, run.startedAt)),
        ),
      );
    total += row?.total ?? 0;
  }
  return total;
}
