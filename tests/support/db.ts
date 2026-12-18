import { randomInt } from "node:crypto";
import { getDb } from "@/db/client";
import { syncStates, users } from "@/db/schema";
import { saveTokens } from "@/lib/github/tokens";

export interface TestUser {
  id: string;
  githubId: number;
  login: string;
  token: string;
}

/** Lifts the 3-month limit, so that tests can use fixed dates. */
export async function allowFullHistory(userId: string): Promise<void> {
  await getDb().insert(syncStates).values({ userId });
}

/** Every test gets its own user, so tests can share one database. */
export async function createUser(): Promise<TestUser> {
  const githubId = randomInt(1, 2 ** 31);
  const login = `user-${githubId}`;
  const token = `gho_secret_${githubId}`;
  const [row] = await getDb()
    .insert(users)
    .values({ githubId, login, avatarUrl: "https://avatars.githubusercontent.com/u/1" })
    .returning({ id: users.id });
  if (!row) throw new Error("No user was created.");
  await saveTokens(getDb(), row.id, { accessToken: token });
  return { id: row.id, githubId, login, token };
}
