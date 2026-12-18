import "server-only";
import { and, asc, count, desc, eq, exists, ilike, isNotNull, isNull, max, ne, or, sql, type SQL } from "drizzle-orm";
import { toIso, toIssue, toOpenPullRequest, toPullRequest, toRepoRef } from "./mappers";
import { readSyncStatus } from "./sync-status";
import { OVERVIEW_SIZE, PAGE_SIZE, TOP_REPOS, type UserData } from "./types";
import { getDb, type Database } from "@/db/client";
import { issues, pullRequests, repos, syncStates } from "@/db/schema";
import type { IssueState, ItemQuery, ItemSort, PaletteEntry, PullRequestState } from "@/types/domain";

const MAX_POSTGRES_INTEGER = 2_147_483_647;

/** A LIKE pattern that finds the text anywhere, with its wildcards taken literally. */
function containsPattern(text: string): string {
  return `%${text.replace(/[\\%_]/g, "\\$&")}%`;
}

type ItemTable = typeof pullRequests | typeof issues;

/** The user's items, without those from before the history limit. */
function ownItems(table: ItemTable, userId: string): SQL | undefined {
  return and(
    eq(table.userId, userId),
    sql`${table.updatedAt} >= coalesce(
      (select ${syncStates.historySince} from ${syncStates} where ${syncStates.userId} = ${userId}), '-infinity')`,
  );
}

function itemFilters(table: ItemTable, userId: string, query: Pick<ItemQuery<string>, "search" | "repo">): SQL | undefined {
  const search = query.search?.trim();
  const repo = query.repo?.trim();
  const number = Number(/^#?(\d+)$/.exec(search ?? "")?.[1]);
  return and(
    ownItems(table, userId),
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

const chosenRepoOf = (table: ItemTable) =>
  and(eq(repos.userId, table.userId), eq(repos.githubId, table.repoGithubId), eq(repos.isSelected, true));

/** The repos with most rows of a list, before its repo filter. */
async function listTopRepos(db: Database, table: ItemTable, userId: string, query: Pick<ItemQuery<string>, "search" | "state">) {
  const total = count();
  return db
    .select({ name: repos.nameWithOwner, count: total })
    .from(table)
    .innerJoin(repos, chosenRepoOf(table))
    .where(and(itemFilters(table, userId, { search: query.search }), sql`${table.state} = ${query.state}`))
    .groupBy(repos.nameWithOwner)
    .orderBy(desc(total), asc(sql`lower(${repos.nameWithOwner})`))
    .limit(TOP_REPOS);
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
  // Joining through these also leaves out the repos that aren't chosen.
  const repoOfPull = chosenRepoOf(pullRequests);
  const repoOfIssue = chosenRepoOf(issues);

  return {
    async listOpenPullRequests() {
      const rows = await db
        .select({ pull: pullRequests, repo: repos })
        .from(pullRequests)
        .innerJoin(repos, repoOfPull)
        .where(
          and(
            ownItems(pullRequests, userId),
            eq(pullRequests.state, "OPEN"),
            eq(repos.isArchived, false),
            isNull(pullRequests.unavailableAt),
            isNull(repos.unavailableAt),
          ),
        )
        .orderBy(...itemOrder(pullRequests, "updated-desc"));
      return rows.map(({ pull, repo }) => toOpenPullRequest(pull, repo));
    },

    async listRecentlyMerged(limit) {
      const rows = await db
        .select({ pull: pullRequests, repo: repos })
        .from(pullRequests)
        .innerJoin(repos, repoOfPull)
        .where(and(ownItems(pullRequests, userId), eq(pullRequests.state, "MERGED"), isNotNull(pullRequests.mergedAt)))
        .orderBy(desc(pullRequests.mergedAt), desc(pullRequests.githubId))
        .limit(limit);
      return rows.map(({ pull, repo }) => toPullRequest(pull, repo));
    },

    async listPullRequests(query) {
      const filters = itemFilters(pullRequests, userId, query);
      const [rows, totals, topRepos] = await Promise.all([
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
        listTopRepos(db, pullRequests, userId, query),
      ]);
      const counts = countsByState<PullRequestState>(["OPEN", "MERGED", "CLOSED"], totals);
      return {
        items: rows.map(({ pull, repo }) => toPullRequest(pull, repo)),
        page: pageNumber(query.page),
        pageSize: PAGE_SIZE,
        total: counts[query.state],
        counts,
        topRepos,
      };
    },

    async listIssues(query) {
      const filters = itemFilters(issues, userId, query);
      const [rows, totals, topRepos] = await Promise.all([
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
        listTopRepos(db, issues, userId, query),
      ]);
      const counts = countsByState<IssueState>(["OPEN", "CLOSED"], totals);
      return {
        items: rows.map(({ issue, repo }) => toIssue(issue, repo)),
        page: pageNumber(query.page),
        pageSize: PAGE_SIZE,
        total: counts[query.state],
        counts,
        topRepos,
      };
    },

    async listContributedRepos() {
      const rows = await db
        .select()
        .from(repos)
        .where(and(eq(repos.userId, userId), or(isNotNull(repos.lastContributionAt), eq(repos.isSelected, true))))
        .orderBy(sql`${repos.lastContributionAt} desc nulls last`, asc(repos.githubId));
      return rows.map((row) => ({
        id: row.githubId,
        repo: toRepoRef(row),
        ownerAvatarUrl: row.ownerAvatarUrl,
        isSelected: row.isSelected,
        pullRequests: { open: row.openPulls, merged: row.mergedPulls, closed: row.closedPulls },
        issues: { open: row.openIssues, closed: row.closedIssues },
        lastContributionAt: toIso(row.lastContributionAt),
      }));
    },

    async listActiveRepos(limit) {
      const countWhere = (state: string, column: ItemTable["state"]) =>
        sql<number>`count(*) filter (where ${column} = ${state})`.mapWith(Number);
      const pullTotals = db
        .select({
          repoId: pullRequests.repoGithubId,
          open: countWhere("OPEN", pullRequests.state).as("pulls_open"),
          merged: countWhere("MERGED", pullRequests.state).as("pulls_merged"),
          closed: countWhere("CLOSED", pullRequests.state).as("pulls_closed"),
          lastAt: max(pullRequests.updatedAt).as("pulls_last_at"),
        })
        .from(pullRequests)
        .where(ownItems(pullRequests, userId))
        .groupBy(pullRequests.repoGithubId)
        .as("pull_totals");
      const issueTotals = db
        .select({
          repoId: issues.repoGithubId,
          open: countWhere("OPEN", issues.state).as("issues_open"),
          closed: countWhere("CLOSED", issues.state).as("issues_closed"),
          lastAt: max(issues.updatedAt).as("issues_last_at"),
        })
        .from(issues)
        .where(ownItems(issues, userId))
        .groupBy(issues.repoGithubId)
        .as("issue_totals");

      // greatest() skips nulls; it is null only for a repo without items.
      const lastActivity = sql<Date>`greatest(${pullTotals.lastAt}, ${issueTotals.lastAt})`.mapWith(pullRequests.updatedAt);
      const rows = await db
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
        .where(and(eq(repos.userId, userId), eq(repos.isSelected, true), sql`${lastActivity} is not null`))
        .orderBy(desc(lastActivity), asc(repos.githubId))
        .limit(limit);
      return rows.map((row) => ({
        id: row.repo.githubId,
        repo: toRepoRef(row.repo),
        pullRequests: { open: row.pullsOpen ?? 0, merged: row.pullsMerged ?? 0, closed: row.pullsClosed ?? 0 },
        issues: { open: row.issuesOpen ?? 0, closed: row.issuesClosed ?? 0 },
        lastActivityAt: row.lastActivity.toISOString(),
      }));
    },

    async getRepository(nameWithOwner) {
      // A deleted repo's name can be in use again; the one that still exists wins.
      const [repo] = await db
        .select()
        .from(repos)
        .where(and(eq(repos.userId, userId), eq(repos.isSelected, true), eq(sql`lower(${repos.nameWithOwner})`, nameWithOwner.toLowerCase())))
        .orderBy(sql`${repos.unavailableAt} desc nulls first`)
        .limit(1);
      if (!repo) return null;

      const isPullHere = and(ownItems(pullRequests, userId), eq(pullRequests.repoGithubId, repo.githubId));
      const isIssueHere = and(ownItems(issues, userId), eq(issues.repoGithubId, repo.githubId));
      const latestIssues = (state: IssueState) =>
        db
          .select()
          .from(issues)
          .where(and(isIssueHere, eq(issues.state, state)))
          .orderBy(...itemOrder(issues, "updated-desc"))
          .limit(OVERVIEW_SIZE);
      const [openPulls, finishedPulls, openIssues, closedIssues, pullTotals, issueTotals] = await Promise.all([
        db
          .select()
          .from(pullRequests)
          .where(and(isPullHere, eq(pullRequests.state, "OPEN")))
          .orderBy(...itemOrder(pullRequests, "updated-desc")),
        db
          .select()
          .from(pullRequests)
          .where(and(isPullHere, ne(pullRequests.state, "OPEN")))
          .orderBy(...itemOrder(pullRequests, "updated-desc"))
          .limit(OVERVIEW_SIZE),
        latestIssues("OPEN"),
        latestIssues("CLOSED"),
        db
          .select({ state: pullRequests.state, total: count(), lastAt: max(pullRequests.updatedAt) })
          .from(pullRequests)
          .where(isPullHere)
          .groupBy(pullRequests.state),
        db
          .select({ state: issues.state, total: count(), lastAt: max(issues.updatedAt) })
          .from(issues)
          .where(isIssueHere)
          .groupBy(issues.state),
      ]);
      const activity = [...pullTotals, ...issueTotals].map(({ lastAt }) => lastAt?.getTime() ?? 0);
      if (activity.length === 0) return null;

      const pulls = countsByState<PullRequestState>(["OPEN", "MERGED", "CLOSED"], pullTotals);
      const issueCounts = countsByState<IssueState>(["OPEN", "CLOSED"], issueTotals);
      return {
        summary: {
          id: repo.githubId,
          repo: toRepoRef(repo),
          pullRequests: { open: pulls.OPEN, merged: pulls.MERGED, closed: pulls.CLOSED },
          issues: { open: issueCounts.OPEN, closed: issueCounts.CLOSED },
          lastActivityAt: new Date(Math.max(...activity)).toISOString(),
        },
        openPullRequests: openPulls.map((row) => toOpenPullRequest(row, repo)),
        finishedPullRequests: finishedPulls.map((row) => toPullRequest(row, repo)),
        openIssues: openIssues.map((row) => toIssue(row, repo)),
        closedIssues: closedIssues.map((row) => toIssue(row, repo)),
      };
    },

    async listRepoNames() {
      const rows = await db
        .selectDistinct({ name: repos.nameWithOwner })
        .from(repos)
        .where(
          and(
            eq(repos.userId, userId),
            or(
              exists(db.select().from(pullRequests).where(and(ownItems(pullRequests, userId), repoOfPull))),
              exists(db.select().from(issues).where(and(ownItems(issues, userId), repoOfIssue))),
            ),
          ),
        );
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
          .where(ownItems(pullRequests, userId)),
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
          .where(ownItems(issues, userId)),
        db
          .select({ id: repos.githubId, repo: repos.nameWithOwner, url: repos.url })
          .from(repos)
          .where(and(eq(repos.userId, userId), eq(repos.isSelected, true))),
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
      for (const repo of repoRows) {
        const at = repoActivity.get(repo.id);
        if (at !== undefined) entries.push({ at, entry: { type: "repo", ...repo } });
      }
      return entries
        .sort((a, b) => b.at - a.at || a.entry.id.localeCompare(b.entry.id))
        .map(({ entry }) => entry);
    },

    getSyncStatus: () => readSyncStatus(db, userId),
  };
}
