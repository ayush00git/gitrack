import "server-only";
import { and, eq, inArray, sql } from "drizzle-orm";
import type { Database } from "@/db/client";
import { repos, users } from "@/db/schema";

/**
 * Makes these the user's chosen repos, and no others. Ids that aren't the user's are
 * ignored. A repo that is dropped counts as never synced, so choosing it again fetches
 * whatever changed meanwhile.
 */
export async function saveRepoSelection(db: Database, userId: string, ids: string[]): Promise<void> {
  const isChosen = ids.length > 0 ? inArray(repos.githubId, ids) : sql`false`;
  await db.transaction(async (tx) => {
    // Syncs lock the user row first too, so the two can't deadlock.
    await tx.select({ id: users.id }).from(users).where(eq(users.id, userId)).for("no key update");
    await tx
      .update(repos)
      .set({ isSelected: sql`${isChosen}`, syncedThrough: sql`case when ${isChosen} then ${repos.syncedThrough} end` })
      .where(and(eq(repos.userId, userId)));
  });
}
