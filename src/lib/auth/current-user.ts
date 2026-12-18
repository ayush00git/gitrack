import "server-only";
import { eq } from "drizzle-orm";
import { cache } from "react";
import { z } from "zod";
import { auth } from "./config";
import { getDb } from "@/db/client";
import { users } from "@/db/schema";
import type { CurrentUser } from "@/types/domain";

/** The signed-in user, or null. Checks the database, so a deleted account is signed out everywhere. */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const id = z.uuid().safeParse((await auth())?.user?.id);
  if (!id.success) return null;
  const [user] = await getDb()
    .select({ id: users.id, login: users.login, name: users.name, avatarUrl: users.avatarUrl })
    .from(users)
    .where(eq(users.id, id.data));
  return user ?? null;
});
