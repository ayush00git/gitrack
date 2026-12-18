import type { UserData } from "@/lib/data/types";
import type { InboxData } from "@/types/domain";

const RECENTLY_MERGED = 6;
const ACTIVE_REPOS = 8;

/** Everything on the inbox page. The page and its API route share it. */
export async function loadInbox(data: UserData): Promise<InboxData> {
  const [pullRequests, recentlyMerged, repositories] = await Promise.all([
    data.listOpenPullRequests(),
    data.listRecentlyMerged(RECENTLY_MERGED),
    data.listRepositories({ sort: "activity-desc", page: 1 }),
  ]);
  return { pullRequests, recentlyMerged, activeRepos: repositories.items.slice(0, ACTIVE_REPOS) };
}
