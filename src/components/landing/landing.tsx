import { AlertIcon } from "@primer/octicons-react";
import { SignInButton } from "./sign-in-button";
import { Footer } from "@/components/shell/footer";
import { Wordmark } from "@/components/shell/wordmark";
import { signInWithGitHub } from "@/lib/auth/actions";

/** Auth.js sends the user back here with ?error=<code>. */
function explainSignInError(code: string): string {
  if (code === "OAuthCallbackError") return "GitHub sign-in was cancelled or refused. You can try again.";
  return "Sign-in didn't work. Try again in a moment.";
}

export function Landing({ errorCode }: { errorCode?: string }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <main className="mx-auto flex w-full max-w-[1280px] flex-1 flex-col px-4 py-6 md:px-6">
        <Wordmark />
        <div className="my-auto max-w-[36rem] py-12">
          <h1 className="text-xl font-semibold text-balance">Every pull request and issue you&apos;ve opened, in one place</h1>
          <p className="mt-4 text-base text-fg-muted">
            gitrack shows which of your pull requests need you, which are waiting on someone else, and what got
            merged, across every public repository you contribute to.
          </p>
          {errorCode && (
            <p role="alert" className="mt-6 flex gap-2 text-sm">
              <span className="flex h-[21px] shrink-0 items-center text-danger">
                <AlertIcon />
              </span>
              {explainSignInError(errorCode)}
            </p>
          )}
          <form action={signInWithGitHub} className="mt-6">
            <SignInButton />
          </form>
          <p className="mt-6 text-sm text-fg-muted">
            Public repositories only. To read private ones, GitHub would make us ask for write access too, so we
            don&apos;t. gitrack reads your public activity and profile, and never changes anything on GitHub.
          </p>
        </div>
      </main>
      <Footer />
    </div>
  );
}
