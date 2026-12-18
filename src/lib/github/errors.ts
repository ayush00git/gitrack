import type { SyncErrorCode } from "@/types/domain";

/** A failed call to GitHub, already classified. Messages never contain a token or a response body. */
export class GitHubError extends Error {
  constructor(
    readonly code: SyncErrorCode,
    message: string,
    /** For rate limits: when it is worth trying again. */
    readonly retryAt: Date | null = null,
  ) {
    super(message);
    this.name = "GitHubError";
  }
}
