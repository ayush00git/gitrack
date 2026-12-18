import "server-only";
import { getCurrentUser } from "@/lib/auth/current-user";
import type { CurrentUser } from "@/types/domain";
import type { ApiErrorBody } from "./client";

export function apiError(status: number, code: string, message: string): Response {
  const body: ApiErrorBody = { error: { code, message } };
  return Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

export function apiJson<T>(body: T, init?: { status?: number }): Response {
  return Response.json(body, { ...init, headers: { "Cache-Control": "private, no-store" } });
}

/** Runs a route handler for the signed-in user; answers 401 otherwise and hides internal errors. */
export async function withUser(handler: (user: CurrentUser) => Promise<Response>): Promise<Response> {
  try {
    const user = await getCurrentUser();
    if (!user) return apiError(401, "signed_out", "You're signed out. Sign in again to continue.");
    return await handler(user);
  } catch (error) {
    // Name only: driver and fetch errors can carry query parameters or headers.
    console.error("API route failed:", error instanceof Error ? error.name : "unknown error");
    return apiError(500, "internal", "Something went wrong on our side. Try again in a moment.");
  }
}
