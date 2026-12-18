import type { OpenPullRequest } from "@/types/domain";
import { classifyPullRequest, type Classification, type InboxGroup } from "./classify";

export interface InboxItem extends Classification {
  pullRequest: OpenPullRequest;
}

export type Inbox = Record<InboxGroup, InboxItem[]>;

/**
 * Splits open PRs into the inbox groups. Every group is sorted by most recent
 * activity: that is the time each row shows, and a fresh review or failure is
 * likelier to matter now than an old conflict.
 */
export function groupInbox(pullRequests: OpenPullRequest[]): Inbox {
  const inbox: Inbox = { needs_you: [], waiting: [], draft: [] };
  for (const pullRequest of [...pullRequests].sort(byRecentActivity)) {
    const item = { pullRequest, ...classifyPullRequest(pullRequest) };
    inbox[item.group].push(item);
  }
  return inbox;
}

/** Ties break on id, so rows don't swap places between refreshes. */
function byRecentActivity(a: OpenPullRequest, b: OpenPullRequest): number {
  return Date.parse(b.updatedAt) - Date.parse(a.updatedAt) || (a.id < b.id ? -1 : 1);
}
