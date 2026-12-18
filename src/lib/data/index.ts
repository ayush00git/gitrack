import "server-only";
import { and, asc, count, desc, eq, ilike, isNull, max, or, sql, type SQL } from "drizzle-orm";
import { toIssue, toOpenPullRequest, toPullRequest, toRepoRef } from "./mappers";
import { readSyncStatus } from "./sync-status";
import { PAGE_SIZE, type UserData } from "./types";
import { getDb, type Database } from "@/db/client";
import { issues, pullRequests, repos } from "@/db/schema";
import type { IssueState, ItemQuery, ItemSort, PaletteEntry, PullRequestState, RepoSort } from "@/types/domain";

const MAX_POSTGRES_INTEGER = 2_147_483_647;

/** A LIKE pattern that finds the text anywhere, with its wildcards taken literally. */
function containsPattern(text: string): string {
  return `%${text.replace(/[\\%_]/g, "\\$&")}%`;
}

type ItemTable = typeof pullRequests | typeof issues;

function itemFilters(table: ItemTable, userId: string, query: Pick<ItemQuery<string>, "search" | "repo">): SQL | undefined {
  const search = query.search?.trim();
  const repo = query.repo?.trim();
  const number = Number(/^#?(\d+)$/.exec(search ?? "")?.[1]);
  return and(
    eq(table.userId, userId),
    repo ? eq(sql`lower(${repos.nameWithOwner})`, repo.toLowerCase()) : undefined,
    search
      ? or(
          ilike(table.title, containsPattern(search)),
          ilike(repos.nameWithOwner, containsPattern(search)),
          number <= MAX_POSTGRES_INTEGER ? eq(table.number, number) : undefined,
        )
      : undefined,
  );
}

/** The id breaks ties, so a row never moves between pages. */
function itemOrder(table: ItemTable, sort: ItemSort): SQL[] {
  const column = sort.startsWith("updated") ? table.updatedAt : table.createdAt;
  const direction = sort.endsWith("desc") ? desc : asc;
  return [direction(column), direction(table.githubId)];
}

const pageNumber = (page: number) => Math.max(1, Math.floor(page));
const pageOffset = (page: number) => (pageNumber(page) - 1) * PAGE_SIZE;

function countsByState<State extends string>(states: State[], rows: { state: State; total: number }[]) {
  return Object.fromEntries(
    states.map((state) => [state, rows.find((row) => row.state === state)?.total ?? 0]),
  ) as Record<State, number>;
}

/** Reads for one signed-in user. Pass the id from getCurrentUser(), never one from a request. */
export function getUserData(userId: string, db: Database = getDb()): UserData {
  const repoOfPull = and(eq(repos.userId, pullRequests.userId), eq(repos.githubId, pullRequests.repoGithubId));
  const repoOfIssue = and(eq(repos.userId, issues.userId), eq(repos.githubId, issues.repoGithubId));

  return {
    async listOpenPullRequests() {
      const rows = await db
        .select({ pull: pullRequests, repo: repos })
        .from(pullRequests)
        .innerJoin(repos, repoOfPull)
        .where(
          and(
            eq(pullRequests.userId, userId),
            eq(pullRequests.state, "OPEN"),
            eq(repos.isArchived, false),
            isNull(pullRequests.unavailableAt),
            isNull(repos.unavailableAt),
          ),
        )
        .orderBy(...itemOrder(pullRequests, "updated-desc"));
      return rows.map(({ pull, repo }) => toOpenPullRequest(pull, repo));
    },

    async listPullRequests(query) {
      const filters = itemFilters(pullRequests, userId, query);
      const [rows, totals] = await Promise.all([
        db
          .select({ pull: pullRequests, repo: repos })
          .from(pullRequests)
          .innerJoin(repos, repoOfPull)
          .where(and(filters, eq(pullRequests.state, query.state)))
          .orderBy(...itemOrder(pullRequests, query.sort))
          .limit(PAGE_SIZE)
          .offset(pageOffset(query.page)),
        db
          .select({ state: pullRequests.state, total: count() })
          .from(pullRequests)
          .innerJoin(repos, repoOfPull)
          .where(filters)
          .groupBy(pullRequests.state),
      ]);
      const counts = countsByState<PullRequestState>(["OPEN", "MERGED", "CLOSED"], totals);
      return {
        items: rows.map(({ pull, repo }) => toPullRequest(pull, repo)),
        page: pageNumber(query.page),
        pageSize: PAGE_SIZE,
        total: counts[query.state],
        counts,
      };
    },

    async listIssues(query) {
      const filters = itemFilters(issues, userId, query);
      const [rows, totals] = await Promise.all([
        db
          .select({ issue: issues, repo: repos })
          .from(issues)
          .innerJoin(repos, repoOfIssue)
          .where(and(filters, eq(issues.state, query.state)))
          .orderBy(...itemOrder(issues, query.sort))
          .limit(PAGE_SIZE)
          .offset(pageOffset(query.page)),
        db
          .select({ state: issues.state, total: count() })
          .from(issues)
          .innerJoin(repos, repoOfIssue)
          .where(filters)
          .groupBy(issues.state),
      ]);
      const counts = countsByState<IssueState>(["OPEN", "CLOSED"], totals);
      return {
        items: rows.map(({ issue, repo }) => toIssue(issue, repo)),
        page: pageNumber(query.page),
        pageSize: PAGE_SIZE,
        total: counts[query.state],
        counts,
      };
    },

    async listRepositories(query) {
      const pullTotals = db
        .select({
          repoId: pullRequests.repoGithubId,
          open: sql<number>`count(*) filter (where ${pullRequests.state} = 'OPEN')`.mapWith(Number).as("pulls_open"),
          merged: sql<number>`count(*) filter (where ${pullRequests.state} = 'MERGED')`.mapWith(Number).as("pulls_merged"),
          closed: sql<number>`count(*) filter (where ${pullRequests.state} = 'CLOSED')`.mapWith(Number).as("pulls_closed"),
          lastAt: max(pullRequests.updatedAt).as("pulls_last_at"),
        })
        .from(pullRequests)
        .where(eq(pullRequests.userId, userId))
        .groupBy(pullRequests.repoGithubId)
        .as("pull_totals");
      const issueTotals = db
        .select({
          repoId: issues.repoGithubId,
          open: sql<number>`count(*) filter (where ${issues.state} = 'OPEN')`.mapWith(Number).as("issues_open"),
          closed: sql<number>`count(*) filter (where ${issues.state} = 'CLOSED')`.mapWith(Number).as("issues_closed"),
          lastAt: max(issues.updatedAt).as("issues_last_at"),
        })
        .from(issues)
        .where(eq(issues.userId, userId))
        .groupBy(issues.repoGithubId)
        .as("issue_totals");

      // greatest() skips nulls; it is null only for a repo left without items, for example after a transfer.
      const lastActivity = sql<Date>`greatest(${pullTotals.lastAt}, ${issueTotals.lastAt})`.mapWith(pullRequests.updatedAt);
      const open = sql`coalesce(${pullTotals.open}, 0) + coalesce(${issueTotals.open}, 0)`;
      const search = query.search?.trim();
      const where = and(
        eq(repos.userId, userId),
        sql`${lastActivity} is not null`,
        search ? ilike(repos.nameWithOwner, containsPattern(search)) : undefined,
      );
      const byName = [asc(sql`lower(${repos.nameWithOwner})`), asc(repos.githubId)];
      const order: Record<RepoSort, SQL[]> = {
        "activity-desc": [desc(lastActivity), ...byName],
        "name-asc": byName,
        "open-desc": [desc(open), ...byName],
        "merged-desc": [desc(sql`coalesce(${pullTotals.merged}, 0)`), ...byName],
      };

      const [rows, totals] = await Promise.all([
        db
          .select({
            repo: repos,
            pullsOpen: pullTotals.open,
            pullsMerged: pullTotals.merged,
            pullsClosed: pullTotals.closed,
            issuesOpen: issueTotals.open,
            issuesClosed: issueTotals.closed,
            lastActivity,
          })
          .from(repos)
          .leftJoin(pullTotals, eq(pullTotals.repoId, repos.githubId))
          .leftJoin(issueTotals, eq(issueTotals.repoId, repos.githubId))
          .where(where)
          .orderBy(...order[query.sort])
          .limit(PAGE_SIZE)
          .offset(pageOffset(query.page)),
        db
          .select({ total: count() })
          .from(repos)
          .leftJoin(pullTotals, eq(pullTotals.repoId, repos.githubId))
          .leftJoin(issueTotals, eq(issueTotals.repoId, repos.githubId))
          .where(where),
      ]);
      return {
        items: rows.map((row) => ({
          id: row.repo.githubId,
          repo: toRepoRef(row.repo),
          pullRequests: { open: row.pullsOpen ?? 0, merged: row.pullsMerged ?? 0, closed: row.pullsClosed ?? 0 },
          issues: { open: row.issuesOpen ?? 0, closed: row.issuesClosed ?? 0 },
          lastActivityAt: row.lastActivity.toISOString(),
        })),
        page: pageNumber(query.page),
        pageSize: PAGE_SIZE,
        total: totals[0]?.total ?? 0,
      };
    },

    async listRepoNames() {
      const rows = await db
        .selectDistinct({ name: repos.nameWithOwner })
        .from(repos)
        .where(eq(repos.userId, userId));
      return rows.map(({ name }) => name).sort((a, b) => a.localeCompare(b, "en", { sensitivity: "base" }));
    },

    async listPaletteEntries() {
      const [pullRows, issueRows, repoRows] = await Promise.all([
        db
          .select({
            id: pullRequests.githubId,
            repoId: pullRequests.repoGithubId,
            repo: repos.nameWithOwner,
            number: pullRequests.number,
            title: pullRequests.title,
            url: pullRequests.url,
            state: pullRequests.state,
            isDraft: pullRequests.isDraft,
            updatedAt: pullRequests.updatedAt,
          })
          .from(pullRequests)
          .innerJoin(repos, repoOfPull)
          .where(eq(pullRequests.userId, userId)),
        db
          .select({
            id: issues.githubId,
            repoId: issues.repoGithubId,
            repo: repos.nameWithOwner,
            number: issues.number,
            title: issues.title,
            url: issues.url,
            state: issues.state,
            stateReason: issues.stateReason,
            updatedAt: issues.updatedAt,
          })
          .from(issues)
          .innerJoin(repos, repoOfIssue)
          .where(eq(issues.userId, userId)),
        db
          .select({ id: repos.githubId, repo: repos.nameWithOwner, url: repos.url })
          .from(repos)
          .where(eq(repos.userId, userId)),
      ]);

      const entries: { at: number; entry: PaletteEntry }[] = [];
      const repoActivity = new Map<string, number>();
      const add = (repoId: string, updatedAt: Date, entry: PaletteEntry) => {
        const at = updatedAt.getTime();
        entries.push({ at, entry });
        repoActivity.set(repoId, Math.max(at, repoActivity.get(repoId) ?? 0));
      };
      for (const { repoId, updatedAt, ...pull } of pullRows) add(repoId, updatedAt, { type: "pull", ...pull });
      for (const { repoId, updatedAt, ...issue } of issueRows) add(repoId, updatedAt, { type: "issue", ...issue });
      for (const repo of repoRows) entries.push({ at: repoActivity.get(repo.id) ?? 0, entry: { type: "repo", ...repo } });
      return entries
        .sort((a, b) => b.at - a.at || a.entry.id.localeCompare(b.entry.id))
        .map(({ entry }) => entry);
    },

    getSyncStatus: () => readSyncStatus(db, userId),
  };
}
