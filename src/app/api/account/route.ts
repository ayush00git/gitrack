import { getDb } from "@/db/client";
import { apiError, apiJson, withUser } from "@/lib/api/server";
import { signOut } from "@/lib/auth/config";
import { deleteAccount } from "@/lib/auth/delete-account";
import { isSameOrigin } from "@/lib/auth/same-origin";

export async function DELETE(request: Request) {
  if (!isSameOrigin(request)) return apiError(403, "cross_site", "This request didn't come from gitrack.");
  return withUser(async (user) => {
    const grantRevoked = await deleteAccount(getDb(), user.id);
    await signOut({ redirect: false });
    return apiJson({ grantRevoked });
  });
}
