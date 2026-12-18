import type { IssueQuery, PullRequestQuery } from "@/types/domain";

/** Text for an empty tab while a search or repo filter is on; undefined when neither is. */
export function describeNoMatches<State extends string>(
  query: PullRequestQuery | IssueQuery,
  noun: string,
  tabs: { state: State; label: string }[],
  counts: Record<State, number> | undefined,
): { title: string; description?: string } | undefined {
  if (!query.search && !query.repo) return undefined;
  const elsewhere = tabs.filter(({ state }) => state !== query.state && counts?.[state]).map(({ label }) => label);
  return {
    title: `No ${query.state.toLowerCase()} ${noun} match`,
    description:
      elsewhere.length > 0
        ? `There are matches under ${elsewhere.join(" and ")}.`
        : "Try a different search, or clear the filters.",
  };
}
