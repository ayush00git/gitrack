import "server-only";
import { eq } from "drizzle-orm";
import type { Database } from "@/db/client";
import { users } from "@/db/schema";
import { revokeGrant } from "@/lib/github/revoke";
import { getAccessToken } from "@/lib/github/tokens";

/**
 * Deletes the user and, by cascade, everything stored about them. Then asks GitHub to drop
 * gitrack's authorization, and returns whether that worked: it must not hold up the deletion.
 */
export async function deleteAccount(db: Database, userId: string, fetchFn: typeof fetch = fetch): Promise<boolean> {
  const token = await getAccessToken(db, userId, fetchFn).catch(() => null);
  await db.delete(users).where(eq(users.id, userId));
  return token !== null && (await revokeGrant(token, fetchFn));
}
