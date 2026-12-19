import { MERGES } from "@/lib/card/snippet";
import type { CardTheme } from "@/lib/card/drawing";

const PAGES: Record<CardTheme, string> = { dark: "bg-[#0d1117]", light: "bg-white outline-1 outline-line" };
const FILES = ["skyline", ...Array.from({ length: MERGES }, (_, index) => `merge-${index + 1}`), "footer"];

/** The card as it looks on a GitHub profile. `version` makes the browser fetch it again after a change. */
export function CardPreview({ theme, version }: { theme: CardTheme; version: number }) {
  return (
    <div className={`rounded-block p-4 md:p-8 ${PAGES[theme]}`}>
      <div className="mx-auto flex max-w-[840px] flex-col">
        {FILES.map((file) => (
          // Made on request for one user, so there is nothing for next/image to optimise.
          // eslint-disable-next-line @next/next/no-img-element
          <img
            key={file}
            src={`/api/card/preview?file=${file}-${theme}.svg&v=${version}`}
            alt={file === "skyline" ? "Preview of your card: a city with a lit window for each merged pull request" : ""}
            className={`block h-auto w-full ${file === "skyline" ? "aspect-[2/1]" : ""}`}
          />
        ))}
      </div>
    </div>
  );
}
