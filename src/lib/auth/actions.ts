"use server";

import { signIn, signOut } from "./config";

export async function signInWithGitHub(): Promise<void> {
  await signIn("github", { redirectTo: "/" });
}

export async function signOutOfGitrack(): Promise<void> {
  await signOut({ redirectTo: "/" });
}
