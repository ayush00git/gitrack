import { getDb } from "@/db/client";
import { MERGES } from "@/lib/card/snippet";
import { findCardOwner, loadCard } from "@/lib/card/store";

/** Where a row of the card leads: the PR it shows right now, so READMEs never need new links. */
export async function GET(request: Request, { params }: RouteContext<"/card/[login]/open/[number]">): Promise<Response> {
  const { login, number } = await params;
  const db = getDb();
  const owner = await findCardOwner(db, login);
  const position = /^[1-9]$/.test(number) && Number(number) <= MERGES ? Number(number) : null;
  const merge = owner && position ? (await loadCard(db, owner)).recent[position - 1] : undefined;
  const url = merge?.latest.url;
  // Only ever to GitHub, so that nobody can make these links lead somewhere else.
  const target = url?.startsWith("https://github.com/") ? url : new URL("/", process.env.AUTH_URL ?? request.url).href;
  return new Response(null, { status: 302, headers: { Location: target, "Cache-Control": "public, max-age=0, s-maxage=300" } });
}
