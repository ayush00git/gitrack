import { z } from "zod";
import { getDb } from "@/db/client";
import { apiError, apiJson, withUser } from "@/lib/api/server";
import { isSameOrigin } from "@/lib/auth/same-origin";
import { getUserData } from "@/lib/data";
import { saveRepoSelection } from "@/lib/data/selection";

const bodySchema = z.object({ ids: z.array(z.string().min(1).max(200)).max(10_000) });

/** Every repo to choose from. */
export function GET(): Promise<Response> {
  return withUser(async (user) => apiJson(await getUserData(user.id).listContributedRepos()));
}

/** Replaces the choice of repos. */
export async function PUT(request: Request): Promise<Response> {
  if (!isSameOrigin(request)) return apiError(403, "cross_site", "This request didn't come from gitrack.");
  return withUser(async (user) => {
    const body = bodySchema.safeParse(await request.json().catch(() => null));
    if (!body.success) return apiError(400, "bad_request", "The choice of repositories wasn't valid.");
    await saveRepoSelection(getDb(), user.id, body.data.ids);
    return new Response(null, { status: 204 });
  });
}
