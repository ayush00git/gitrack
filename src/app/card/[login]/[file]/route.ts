import { after } from "next/server";
import { getDb } from "@/db/client";
import { drawCardFile, isCardFile } from "@/lib/card/files";
import { svgResponse } from "@/lib/card/response";
import { findCardOwner, loadCard } from "@/lib/card/store";
import { acquireLease } from "@/lib/sync/lease";
import { runSync } from "@/lib/sync/run";

/** Public, and shown on other sites: GitHub fetches it for everyone who views a profile. */
export const maxDuration = 300;

const CACHE = "public, max-age=1800, s-maxage=1800";

/** Says the same for people who don't exist and for those whose card is off. */
const notFound = () =>
  new Response("There is no card here.", { status: 404, headers: { "Cache-Control": "public, max-age=60, s-maxage=60" } });

export async function GET(_request: Request, { params }: RouteContext<"/card/[login]/[file]">): Promise<Response> {
  const { login, file } = await params;
  if (!isCardFile(file)) return notFound();
  try {
    const db = getDb();
    const owner = await findCardOwner(db, login);
    if (!owner) return notFound();
    const svg = drawCardFile(file, await loadCard(db, owner));
    if (!svg) return notFound();
    // Answers with what is there, and gets newer numbers for the next viewer.
    if (file.startsWith("skyline")) {
      after(async () => {
        const run = await acquireLease(db, owner.id, "card");
        if (run) await runSync(db, run);
      });
    }
    return svgResponse(svg, CACHE);
  } catch (error) {
    console.error("Card failed:", error instanceof Error ? error.name : "unknown error");
    return new Response("The card can't be drawn right now.", { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
