import { apiJson, withUser } from "@/lib/api/server";
import { getUserData } from "@/lib/data";
import { parseRepoQuery } from "@/lib/filters/url-state";

export function GET(request: Request): Promise<Response> {
  return withUser(async (user) => {
    const query = parseRepoQuery(new URL(request.url).searchParams);
    return apiJson(await getUserData(user.id).listRepositories(query));
  });
}
