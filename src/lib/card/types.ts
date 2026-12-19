export interface CardProject {
  /** "owner/name" */
  name: string;
  merged: number;
  /** Its latest merged PR. Null if GitHub didn't say. */
  latest: { number: number; title: string; url: string } | null;
}

/** What a card shows: merged PRs only, all of them public. */
export interface CardData {
  login: string;
  /** Most merged first. */
  projects: CardProject[];
  /** The projects whose latest PR was merged most recently, newest first. */
  recent: (CardProject & { latest: NonNullable<CardProject["latest"]> })[];
}

export const projectName = (name: string) => name.split("/")[1] ?? name;
