import "server-only";
import type { UserData } from "./types";

/** Reads for one signed-in user. Pass the id from getCurrentUser(), never one from a request. */
export function getUserData(userId: string): UserData {
  throw new Error(`Data access is not implemented yet (user ${userId}).`);
}
