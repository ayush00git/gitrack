import { repoPath } from "@/lib/filters/repo-path";
import type { PaletteEntry } from "@/types/domain";

export const MAX_RESULTS = 50;
export const MAX_RECENT = 10;

/** An entry with its searchable text prepared once, so each keystroke only scans. */
export interface IndexedEntry {
  entry: PaletteEntry;
  /** A page on GitHub, or a path in gitrack for repos. */
  href: string;
  title: string;
  /** "owner/name#123", or "owner/name" for repos. */
  reference: string;
  repoName: string;
}

export interface PaletteResults {
  items: IndexedEntry[];
  total: number;
}

export function indexEntries(entries: PaletteEntry[]): IndexedEntry[] {
  const withPulls = new Set<string>();
  const withIssues = new Set<string>();
  for (const { type, repo } of entries) {
    if (type === "pull") withPulls.add(repo);
    if (type === "issue") withIssues.add(repo);
  }
  return entries.map((entry) => {
    const repo = entry.repo.toLowerCase();
    const isRepo = entry.type === "repo";
    return {
      entry,
      href: isRepo
        ? repoPath(entry.repo, { hasPullRequests: withPulls.has(entry.repo), hasIssues: withIssues.has(entry.repo) })
        : entry.url,
      title: isRepo ? "" : entry.title.toLowerCase(),
      reference: isRepo ? repo : `${repo}#${entry.number}`,
      repoName: repo.slice(repo.indexOf("/") + 1),
    };
  });
}

/** 3 for a whole word, 2 for the start of one, 1 anywhere inside, 0 for no match. */
function wordMatch(text: string, word: string): number {
  let best = 0;
  for (let at = text.indexOf(word); at !== -1; at = text.indexOf(word, at + 1)) {
    const startsWord = at === 0 || !isWordCharacter(text[at - 1]);
    const endsWord = !isWordCharacter(text[at + word.length]);
    best = Math.max(best, startsWord ? (endsWord ? 3 : 2) : 1);
    if (best === 3) break;
  }
  return best;
}

function isWordCharacter(character: string | undefined): boolean {
  return character !== undefined && /[\p{L}\p{N}]/u.test(character);
}

/** How well one typed word fits an entry; 0 rules the entry out. */
function scoreWord({ entry, title, reference, repoName }: IndexedEntry, word: string): number {
  if (entry.type !== "repo" && /^#?\d+$/.test(word) && word.replace("#", "") === String(entry.number)) return 100;
  if (entry.type === "repo" && (word === repoName || word === reference)) return 50;
  return Math.max(wordMatch(title, word) * 4, wordMatch(reference, word) * 3);
}

/**
 * Entries matching every word of the query, best first. Ties keep the incoming
 * order, newest activity first. An empty query returns the most recent entries.
 */
export function searchEntries(index: IndexedEntry[], query: string): PaletteResults {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return { items: index.slice(0, MAX_RECENT), total: index.length };

  const phrase = words.join(" ");
  const matches: { item: IndexedEntry; score: number }[] = [];
  for (const item of index) {
    let score = 0;
    for (const word of words) {
      const wordScore = scoreWord(item, word);
      if (wordScore === 0) {
        score = 0;
        break;
      }
      score += wordScore;
    }
    if (score === 0) continue;
    if (words.length > 1 && item.title.includes(phrase)) score += 10;
    matches.push({ item, score });
  }
  matches.sort((a, b) => b.score - a.score);
  return { items: matches.slice(0, MAX_RESULTS).map(({ item }) => item), total: matches.length };
}
