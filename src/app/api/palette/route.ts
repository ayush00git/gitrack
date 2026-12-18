import { apiJson, withUser } from "@/lib/api/server";
import { getUserData } from "@/lib/data";

export function GET(): Promise<Response> {
  return withUser(async (user) => apiJson(await getUserData(user.id).listPaletteEntries()));
}
