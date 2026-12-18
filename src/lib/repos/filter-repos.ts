import type { ContributedRepo } from "@/types/domain";

export type RepoOrder = "recent" | "open" | "most" | "name";

const openCount = ({ pullRequests, issues }: ContributedRepo) => pullRequests.open + issues.open;
const totalCount = ({ pullRequests: p, issues: i }: ContributedRepo) => p.open + p.merged + p.closed + i.open + i.closed;

/** Repos whose name has every typed word, in the chosen order. They arrive latest first, which also breaks ties. */
export function filterRepos(repos: ContributedRepo[], search: string, order: RepoOrder): ContributedRepo[] {
  const words = search.toLowerCase().split(/\s+/).filter(Boolean);
  const matches = repos.filter(({ repo }) => {
    const name = repo.nameWithOwner.toLowerCase();
    return words.every((word) => name.includes(word));
  });
  switch (order) {
    case "recent":
      return matches;
    case "open":
      return matches.sort((a, b) => openCount(b) - openCount(a));
    case "most":
      return matches.sort((a, b) => totalCount(b) - totalCount(a));
    case "name":
      return matches.sort((a, b) =>
        a.repo.nameWithOwner.localeCompare(b.repo.nameWithOwner, "en", { sensitivity: "base" }),
      );
  }
}
