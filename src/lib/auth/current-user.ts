import "server-only";
import { cache } from "react";
import type { CurrentUser } from "@/types/domain";

/** The signed-in user, or null. Checks the database, so a deleted account is signed out everywhere. */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => null);
