import { Footer } from "@/components/shell/footer";
import { Wordmark } from "@/components/shell/wordmark";

export function Landing() {
  return (
    <div className="flex min-h-dvh flex-col">
      <main className="mx-auto w-full max-w-[1012px] flex-1 px-4 py-6 md:px-6">
        <Wordmark />
      </main>
      <Footer />
    </div>
  );
}
