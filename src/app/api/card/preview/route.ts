import { getDb } from "@/db/client";
import { apiError, withUser } from "@/lib/api/server";
import { drawCardFile } from "@/lib/card/files";
import { svgResponse } from "@/lib/card/response";
import { loadCard } from "@/lib/card/store";

/** The signed-in user's own card, also while it is switched off. */
export function GET(request: Request): Promise<Response> {
  return withUser(async (user) => {
    const svg = drawCardFile(new URL(request.url).searchParams.get("file") ?? "", await loadCard(getDb(), user));
    return svg ? svgResponse(svg, "private, no-store") : apiError(404, "not_found", "There is no such image.");
  });
}
