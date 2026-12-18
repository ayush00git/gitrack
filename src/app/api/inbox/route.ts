import { apiJson, withUser } from "@/lib/api/server";
import { getUserData } from "@/lib/data";

export async function GET() {
  return withUser(async (user) => apiJson(await getUserData(user.id).listOpenPullRequests()));
}
