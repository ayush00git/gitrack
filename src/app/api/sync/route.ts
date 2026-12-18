import { after } from "next/server";
import { z } from "zod";
import { getDb } from "@/db/client";
import { apiError, apiJson, withUser } from "@/lib/api/server";
import { isSameOrigin } from "@/lib/auth/same-origin";
import { getUserData } from "@/lib/data";
import { acquireLease } from "@/lib/sync/lease";
import { runSync } from "@/lib/sync/run";

/** The sync runs after the response, so on serverless hosts a first import needs the time. */
export const maxDuration = 300;

const bodySchema = z.object({ reason: z.enum(["stale", "manual", "older", "discover"]) });

export async function GET() {
  return withUser(async (user) => apiJson(await getUserData(user.id).getSyncStatus()));
}

/** Starts a sync if one is due and answers at once. The client polls GET for progress. */
export async function POST(request: Request) {
  if (!isSameOrigin(request)) return apiError(403, "cross_site", "This request didn't come from gitrack.");
  return withUser(async (user) => {
    const body = bodySchema.safeParse(await request.json().catch(() => null));
    if (!body.success) return apiError(400, "bad_request", "The sync request wasn't valid.");
    const db = getDb();
    const run = await acquireLease(db, user.id, body.data.reason);
    if (run) after(() => runSync(db, run));
    return apiJson(await getUserData(user.id).getSyncStatus(), { status: 202 });
  });
}
