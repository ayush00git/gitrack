import { apiJson, withUser } from "@/lib/api/server";
import { getUserData } from "@/lib/data";
import { loadInbox } from "@/lib/inbox/load";

export async function GET() {
  return withUser(async (user) => apiJson(await loadInbox(getUserData(user.id))));
}
