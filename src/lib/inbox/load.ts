import type { UserData } from "@/lib/data/types";
import type { InboxData } from "@/types/domain";

/** Everything on the inbox page. The page and its API route share it. */
export async function loadInbox(data: UserData): Promise<InboxData> {
  const [pullRequests, repos] = await Promise.all([data.listOpenPullRequests(), data.listActiveRepos()]);
  return { pullRequests, repos };
}
