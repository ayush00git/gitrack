import "server-only";
import type { NextAuthConfig } from "next-auth";
import GitHub from "next-auth/providers/github";
import { z } from "zod";
import { getDb } from "@/db/client";
import { recordSignIn } from "./sign-in";

const githubProfile = z.object({
  id: z.number().int().positive(),
  login: z.string().min(1),
  name: z.string().nullish(),
  avatar_url: z.string(),
});

const githubAccount = z.object({
  access_token: z.string().min(1),
  expires_in: z.number().optional(),
  refresh_token: z.string().optional(),
  refresh_token_expires_in: z.coerce.number().optional(),
});

export const authOptions: NextAuthConfig = {
  session: { strategy: "jwt" },
  // Sign-in problems come back to the landing page as /?error=<code>.
  pages: { signIn: "/", signOut: "/", error: "/" },
  providers: [
    GitHub({
      authorization: { params: { scope: "read:user" } },
      checks: ["pkce", "state"],
      userinfo: {
        // The built-in request also asks for private email addresses, which gitrack neither needs nor may read.
        async request({ tokens }: { tokens: { access_token?: string } }) {
          const response = await fetch("https://api.github.com/user", {
            headers: {
              Accept: "application/vnd.github+json",
              Authorization: `Bearer ${tokens.access_token}`,
              "User-Agent": "gitrack",
            },
            signal: AbortSignal.timeout(15_000),
          });
          if (!response.ok) throw new Error(`Reading the GitHub profile failed with HTTP ${response.status}.`);
          return response.json();
        },
      },
    }),
  ],
  callbacks: {
    async jwt({ token, account, profile }) {
      // `account` is only there right after signing in.
      if (!account) return token;
      const user = githubProfile.parse(profile);
      const tokens = githubAccount.parse(account);
      const userId = await recordSignIn(
        getDb(),
        { githubId: user.id, login: user.login, name: user.name ?? null, avatarUrl: user.avatar_url },
        {
          accessToken: tokens.access_token,
          expiresInSeconds: tokens.expires_in,
          refreshToken: tokens.refresh_token,
          refreshTokenExpiresInSeconds: tokens.refresh_token_expires_in,
        },
      );
      // Our user id is all the cookie holds: no token, name or email.
      return { sub: userId };
    },
    session({ session, token }) {
      return { expires: session.expires, user: { id: token.sub } };
    },
  },
  logger: {
    // Names only: the default logger prints causes, which can carry response bodies or query parameters.
    error(error) {
      const cause = error.cause instanceof Error ? error.cause : (error.cause as { err?: unknown } | undefined)?.err;
      console.error("Sign-in error:", error.name, cause instanceof Error ? `(${cause.name})` : "");
    },
  },
};
