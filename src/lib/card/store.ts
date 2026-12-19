import "server-only";
import { and, desc, eq, gt, inArray, isNull, sql } from "drizzle-orm";
import { MERGES } from "./snippet";
import type { CardData } from "./types";
import type { Database } from "@/db/client";
import { cards, repos, syncStates, users } from "@/db/schema";
import type { CardSettings } from "@/types/domain";

type CardOwner = { id: string; login: string };

const isOwnRepo = (nameWithOwner: string, login: string) =>
  nameWithOwner.toLowerCase().startsWith(`${login.toLowerCase()}/`);

/** Whose card an address shows. Null unless that person switched it on. */
export async function findCardOwner(db: Database, login: string): Promise<CardOwner | null> {
  const [owner] = await db
    .select({ id: users.id, login: users.login })
    .from(users)
    .innerJoin(cards, and(eq(cards.userId, users.id), eq(cards.isEnabled, true)))
    .leftJoin(syncStates, eq(syncStates.userId, users.id))
    .where(eq(sql`lower(${users.login})`, login.toLowerCase()))
    // A login can pass on to someone else. Whoever was confirmed to have it last is the one.
    .orderBy(sql`${syncStates.discoveredAt} desc nulls last`)
    .limit(1);
  return owner ?? null;
}

async function readSettings(db: Database, userId: string) {
  const [row] = await db.select().from(cards).where(eq(cards.userId, userId));
  return { isEnabled: row?.isEnabled ?? false, includesOwnRepos: row?.includesOwnRepos ?? false };
}

const mergedRepos = (db: Database, userId: string) =>
  db
    .select()
    .from(repos)
    .where(and(eq(repos.userId, userId), gt(repos.mergedPulls, 0), isNull(repos.unavailableAt)))
    .orderBy(desc(repos.mergedPulls), repos.githubId);

export async function loadCard(db: Database, owner: CardOwner): Promise<CardData> {
  const [{ includesOwnRepos }, rows] = await Promise.all([readSettings(db, owner.id), mergedRepos(db, owner.id)]);
  const shown = rows.filter(
    (row) => !row.isHiddenOnCard && (includesOwnRepos || !isOwnRepo(row.nameWithOwner, owner.login)),
  );
  const projects = shown.map((row) => ({
    name: row.nameWithOwner,
    merged: row.mergedPulls,
    mergedAt: row.lastMergedAt?.getTime() ?? 0,
    latest:
      row.lastMergedNumber !== null && row.lastMergedTitle !== null && row.lastMergedUrl !== null
        ? { number: row.lastMergedNumber, title: row.lastMergedTitle, url: row.lastMergedUrl }
        : null,
  }));
  const recent = projects
    .flatMap(({ latest, ...project }) => (latest ? [{ ...project, latest }] : []))
    .sort((a, b) => b.mergedAt - a.mergedAt)
    .slice(0, MERGES);
  return { login: owner.login, projects, recent };
}

export async function loadCardSettings(db: Database, owner: CardOwner): Promise<CardSettings> {
  const [settings, rows] = await Promise.all([readSettings(db, owner.id), mergedRepos(db, owner.id)]);
  return {
    ...settings,
    projects: rows.map((row) => ({
      id: row.githubId,
      name: row.nameWithOwner,
      merged: row.mergedPulls,
      isOwn: isOwnRepo(row.nameWithOwner, owner.login),
      isHidden: row.isHiddenOnCard,
    })),
  };
}

export interface CardChange {
  isEnabled: boolean;
  includesOwnRepos: boolean;
  /** Replaces the hidden repos. Ids that aren't the user's are ignored. */
  hiddenIds: string[];
}

export async function saveCardSettings(db: Database, userId: string, change: CardChange): Promise<void> {
  const { hiddenIds, ...settings } = change;
  await db.transaction(async (tx) => {
    // Syncs lock the user row first too, so the two can't deadlock.
    await tx.select({ id: users.id }).from(users).where(eq(users.id, userId)).for("no key update");
    await tx
      .insert(cards)
      .values({ userId, ...settings })
      .onConflictDoUpdate({ target: cards.userId, set: settings });
    await tx
      .update(repos)
      .set({ isHiddenOnCard: hiddenIds.length > 0 ? sql`${inArray(repos.githubId, hiddenIds)}` : false })
      .where(eq(repos.userId, userId));
  });
}
