export interface CardProject {
  /** "owner/name" */
  name: string;
  merged: number;
}

export interface CardMerge {
  /** Its project, "owner/name". */
  project: string;
  number: number;
  title: string;
  url: string;
}

/** What a card shows: merged PRs only, all of them public. */
export interface CardData {
  login: string;
  /** Most merged first. */
  projects: CardProject[];
  /** The latest merged PRs, newest first. */
  recent: CardMerge[];
}

export const projectName = (name: string) => name.split("/")[1] ?? name;
