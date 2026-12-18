import type { InboxData, RepositorySummary } from "@/types/domain";
import type { InboxGroup } from "./classify";
import { groupInbox, type InboxItem } from "./group";

export interface WallCard {
  summary: RepositorySummary;
  /** Open PRs: those that need the user first, then the rest, each latest first. */
  items: InboxItem[];
}

export interface RepoWall {
  totals: Record<InboxGroup, number> & { merged: number };
  /** Repos with open PRs, latest activity first. */
  active: WallCard[];
  /** Repos without any. */
  quiet: RepositorySummary[];
}

/** Sorts the open PRs into their repos. */
export function buildRepoWall({ pullRequests, repos }: InboxData): RepoWall {
  const groups = groupInbox(pullRequests);
  const byRepo = new Map<string, InboxItem[]>();
  for (const item of [...groups.needs_you, ...groups.waiting, ...groups.draft]) {
    const name = item.pullRequest.repo.nameWithOwner;
    byRepo.set(name, [...(byRepo.get(name) ?? []), item]);
  }
  const cards = repos.map((summary) => ({ summary, items: byRepo.get(summary.repo.nameWithOwner) ?? [] }));
  return {
    totals: {
      needs_you: groups.needs_you.length,
      waiting: groups.waiting.length,
      draft: groups.draft.length,
      merged: repos.reduce((total, { pullRequests: { merged } }) => total + merged, 0),
    },
    active: cards.filter(({ items }) => items.length > 0),
    quiet: cards.filter(({ items }) => items.length === 0).map(({ summary }) => summary),
  };
}

/** Only the PRs of one group, and only the repos that have some. */
export function filterWall(cards: WallCard[], group: InboxGroup | null): WallCard[] {
  if (!group) return cards;
  return cards
    .map((card) => ({ ...card, items: card.items.filter((item) => item.group === group) }))
    .filter(({ items }) => items.length > 0);
}
