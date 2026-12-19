import { z } from "zod";
import { getDb } from "@/db/client";
import { apiError, apiJson, withUser } from "@/lib/api/server";
import { isSameOrigin } from "@/lib/auth/same-origin";
import { loadCardSettings, saveCardSettings } from "@/lib/card/store";

const bodySchema = z.object({
  isEnabled: z.boolean(),
  includesOwnRepos: z.boolean(),
  hiddenIds: z.array(z.string().min(1).max(200)).max(10_000),
});

export function GET(): Promise<Response> {
  return withUser(async (user) => apiJson(await loadCardSettings(getDb(), user)));
}

export async function PUT(request: Request): Promise<Response> {
  if (!isSameOrigin(request)) return apiError(403, "cross_site", "This request didn't come from gitrack.");
  return withUser(async (user) => {
    const body = bodySchema.safeParse(await request.json().catch(() => null));
    if (!body.success) return apiError(400, "bad_request", "The card settings weren't valid.");
    await saveCardSettings(getDb(), user.id, body.data);
    return apiJson(await loadCardSettings(getDb(), user));
  });
}
