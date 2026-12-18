import { randomInt } from "node:crypto";
import { getDb } from "@/db/client";
import { repos, syncStates, users } from "@/db/schema";
import type { RepoNode } from "@/lib/github/types";
import { toRepoRow } from "@/lib/sync/mapping";
import { saveTokens } from "@/lib/github/tokens";

export interface TestUser {
  id: string;
  githubId: number;
  login: string;
  token: string;
}

/**
 * Puts the user past the repo picker, with these repos chosen. Without a history limit,
 * so that tests can use fixed dates.
 */
export async function chooseRepos(userId: string, nodes: RepoNode[]): Promise<void> {
  await getDb().insert(syncStates).values({ userId, discoveredAt: new Date() }).onConflictDoNothing();
  await getDb()
    .insert(repos)
    .values(nodes.map((node) => ({ ...toRepoRow(node), userId, isSelected: true })))
    .onConflictDoNothing();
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
