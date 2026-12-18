import "server-only";
import { and, eq } from "drizzle-orm";
import type { Database } from "@/db/client";
import { syncStates, users } from "@/db/schema";
import { saveTokens, type GitHubTokens } from "@/lib/github/tokens";

export interface GitHubProfile {
  /** Numeric account id: the only thing that identifies a user. Logins can be renamed and reused. */
  githubId: number;
  login: string;
  name: string | null;
  avatarUrl: string;
}

/** Creates or updates the user, stores their token and returns our user id. */
export async function recordSignIn(db: Database, profile: GitHubProfile, tokens: GitHubTokens): Promise<string> {
  const { githubId, ...details } = profile;
  return db.transaction(async (tx) => {
    const [user] = await tx
      .insert(users)
      .values({ githubId, ...details })
      .onConflictDoUpdate({ target: users.githubId, set: details })
      .returning({ id: users.id });
    if (!user) throw new Error("Saving the user returned no row.");
    await saveTokens(tx, user.id, tokens);
    // With the attempt time cleared as well, the next page load syncs at once.
    await tx
      .update(syncStates)
      .set({ status: "idle", errorCode: null, retryAt: null, lastAttemptAt: null })
      .where(and(eq(syncStates.userId, user.id), eq(syncStates.errorCode, "auth")));
    return user.id;
  });
}
