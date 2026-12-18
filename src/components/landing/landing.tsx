import { AlertIcon } from "@primer/octicons-react";
import { SignInButton } from "./sign-in-button";
import { Footer } from "@/components/shell/footer";
import { Wordmark } from "@/components/shell/wordmark";
import { stagger } from "@/lib/stagger";
import { signInWithGitHub } from "@/lib/auth/actions";

/** Auth.js sends the user back here with ?error=<code>. */
function explainSignInError(code: string): string {
  if (code === "OAuthCallbackError") return "GitHub sign-in was cancelled or refused. You can try again.";
  return "Sign-in didn't work. Try again in a moment.";
}

function Phrase({ index, className, children }: { index: number; className: string; children: React.ReactNode }) {
  return <span style={stagger(index * 2)} className={`mark swipe ${className}`}>{children}</span>;
}

export function Landing({ errorCode }: { errorCode?: string }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <main className="mx-auto flex w-full max-w-[1280px] flex-1 flex-col px-4 py-6 md:px-8">
        <Wordmark />
        <div className="my-auto py-12">
          <h1 className="rise max-w-[14em] text-poster font-semibold tracking-tight">
            Know which pull requests <Phrase index={1} className="block-needs">need you</Phrase>, which are{" "}
            <Phrase index={2} className="block-waiting">waiting</Phrase>, and what got <Phrase index={3} className="block-merged">merged</Phrase>.
          </h1>
          <p style={stagger(5)} className="rise mt-6 max-w-[34rem] text-lg text-fg-muted">
            Pick the public repositories you contribute to. gitrack keeps track of everything you opened there.
          </p>
          {errorCode && (
            <p role="alert" className="mt-6 flex gap-2 text-sm">
              <span className="flex h-[21px] shrink-0 items-center text-danger">
                <AlertIcon />
              </span>
              {explainSignInError(errorCode)}
            </p>
          )}
          <form action={signInWithGitHub} style={stagger(7)} className="rise mt-8">
            <SignInButton />
          </form>
          <p style={stagger(9)} className="rise mt-8 max-w-[34rem] text-sm text-fg-muted">
            Public repositories only. To read private ones, GitHub would make us ask for write access too, so we
            don&apos;t. gitrack reads your public activity and profile, and never changes anything on GitHub.
          </p>
        </div>
      </main>
      <Footer />
    </div>
  );
}
