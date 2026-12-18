"use server";

import { signIn, signOut } from "./config";

/** Signing in leads to the choice of repositories. */
export async function signInWithGitHub(): Promise<void> {
  await signIn("github", { redirectTo: "/repositories" });
}

export async function signOutOfGitrack(): Promise<void> {
  await signOut({ redirectTo: "/" });
}
