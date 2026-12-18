import type { TestUser } from "./db";
import type { ActorNode, IssueNode, OpenPullRequestNode, RepoNode } from "@/lib/github/types";

export const person = (login: string, databaseId: number): ActorNode => ({ __typename: "User", login, databaseId });

export const makeRepo = (name: string, id = `R_${name}`): RepoNode => ({
  id,
  nameWithOwner: name,
  url: `https://github.com/${name}`,
  isArchived: false,
  owner: { avatarUrl: "https://a.test/owner" },
});

export function makePull(repository: RepoNode, number: number, overrides: Partial<OpenPullRequestNode> = {}): OpenPullRequestNode {
  return {
    id: `PR_${repository.id}_${number}`,
    number,
    title: `Pull ${number}`,
    url: `${repository.url}/pull/${number}`,
    state: "OPEN",
    isDraft: false,
    createdAt: "2026-01-01T00:00:00Z",
    updatedAt: "2026-06-01T00:00:00Z",
    closedAt: null,
    mergedAt: null,
    reviewDecision: null,
    repository,
    closingIssuesReferences: { totalCount: 0, nodes: [] },
    mergeable: "MERGEABLE",
    latestOpinionatedReviews: { nodes: [] },
    commits: { nodes: [] },
    headCommit: { nodes: [] },
    timelineItems: { nodes: [] },
    comments: { nodes: [] },
    reviews: { nodes: [] },
    reviewThreads: { nodes: [] },
    ...overrides,
  };
}

export function makeIssue(repository: RepoNode, number: number, overrides: Partial<IssueNode> = {}): IssueNode {
  return {
    id: `I_${repository.id}_${number}`,
    number,
    title: `Issue ${number}`,
    url: `${repository.url}/issues/${number}`,
    state: "OPEN",
    stateReason: null,
    createdAt: "2026-01-01T00:00:00Z",
    updatedAt: "2026-06-01T00:00:00Z",
    closedAt: null,
    repository,
    closedByPullRequestsReferences: { totalCount: 0, nodes: [] },
    ...overrides,
  };
}

export const json = (body: unknown, init?: ResponseInit) => Response.json(body, init);

export interface FakeCall {
  operation: string;
  variables: { search?: string; first?: number; after?: string | null; ids?: string[] };
}

type Answer = Response | undefined | void;
type Intercept = (call: FakeCall) => Answer | Promise<Answer>;

const OPERATION = /query (\w+)/;

/** Answers the sync's GraphQL queries from lists in memory, with GitHub's limit of 1,000 results. */
export class FakeGitHub {
  repos: RepoNode[] = [];
  pulls: OpenPullRequestNode[] = [];
  issues: IssueNode[] = [];
  calls: FakeCall[] = [];
  /** Items the search returns although someone else opened them. */
  foreignIds = new Set<string>();
  /** Can replace any answer. */
  intercept: Intercept = () => undefined;

  constructor(readonly user: Pick<TestUser, "githubId" | "login">) {}

  searches(operation: string): string[] {
    return this.calls.filter((call) => call.operation === operation).map(({ variables }) => variables.search ?? "");
  }

  fetch: typeof fetch = async (_url, init) => {
    const { query, variables } = JSON.parse(String(init?.body)) as { query: string; variables: FakeCall["variables"] };
    const call = { operation: OPERATION.exec(query)?.[1] ?? "", variables };
    this.calls.push(call);
    return (await this.intercept(call)) ?? json({ data: this.answer(call) });
  };

  private answer({ operation, variables }: FakeCall): unknown {
    switch (operation) {
      case "Viewer":
        return {
          viewer: { databaseId: this.user.githubId, login: this.user.login, name: "Test", avatarUrl: "https://a.test/1" },
        };
      case "Counts":
      case "HistoryCounts":
        return Object.fromEntries(
          Object.entries(variables).map(([name, search]) => [name, { issueCount: this.find(String(search)).length }]),
        );
      case "PullRequestsById":
        return { nodes: this.byId(this.pulls, variables.ids) };
      case "IssuesById":
        return { nodes: this.byId(this.issues, variables.ids) };
      case "ReposById":
        return { nodes: this.byId(this.repos, variables.ids) };
      case "DiscoverPulls":
      case "DiscoverIssues": {
        const search = this.page(variables);
        const author = (id: string) => ({ databaseId: this.foreignIds.has(id) ? -1 : this.user.githubId });
        return { search: { ...search, nodes: search.nodes.map((node) => ({ ...node, author: author(node.id) })) } };
      }
      default:
        return { search: this.page(variables) };
    }
  }

  private byId<T extends { id: string }>(items: T[], ids: string[] = []) {
    return ids.map((id) => items.find((item) => item.id === id) ?? null);
  }

  private page({ search = "", first = 0, after }: FakeCall["variables"]) {
    const matches = [...this.find(search)];
    if (search.includes("sort:updated-desc")) matches.sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
    const start = Number(after ?? 0);
    const reachable = matches.slice(0, 1_000);
    const end = start + first;
    return {
      issueCount: matches.length,
      pageInfo: { hasNextPage: end < reachable.length, endCursor: String(end) },
      nodes: reachable.slice(start, end),
    };
  }

  private find(search: string) {
    if (!search.includes(`author:${this.user.login} `) || !search.includes("is:public")) return [];
    const items = search.includes("is:pr") ? this.pulls : this.issues;
    const [, after, until] = /updated:(\d\S+)\.\.(\S+)/.exec(search) ?? [];
    const before = /updated:<(\S+)/.exec(search)?.[1];
    const names = [...search.matchAll(/repo:(\S+)/g)].map(([, name]) => name);
    const since = /updated:>=(\S+)/.exec(search)?.[1];
    const [, from, to] = /created:(\S+)\.\.(\S+)/.exec(search) ?? [];
    return items.filter(
      (item) =>
        this.repos.some(({ id, nameWithOwner }) => id === item.repository.id && (names.length === 0 || names.includes(nameWithOwner))) &&
        (!after || !until || (Date.parse(item.updatedAt) >= Date.parse(after) && Date.parse(item.updatedAt) <= Date.parse(until))) &&
        (!before || Date.parse(item.updatedAt) < Date.parse(before)) &&
        (!search.includes("is:open") || item.state === "OPEN") &&
        (!search.includes("is:closed") || item.state !== "OPEN") &&
        (!since || Date.parse(item.updatedAt) >= Date.parse(since)) &&
        (!from || !to || (Date.parse(item.createdAt) >= Date.parse(from) && Date.parse(item.createdAt) <= Date.parse(to))),
    );
  }
}
