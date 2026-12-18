import { apiJson, withUser } from "@/lib/api/server";
import { getUserData } from "@/lib/data";

/** Answers null when the user has nothing in the repo. */
export function GET(_request: Request, { params }: RouteContext<"/api/repositories/[owner]/[name]">): Promise<Response> {
  return withUser(async (user) => {
    const { owner, name } = await params;
    return apiJson(await getUserData(user.id).getRepository(`${owner}/${name}`));
  });
}
