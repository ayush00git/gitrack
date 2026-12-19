import type { CardTheme } from "@/lib/card/drawing";

const PAGES: Record<CardTheme, string> = { dark: "bg-[#0d1117]", light: "bg-white outline-1 outline-line" };

interface CardPreviewProps {
  theme: CardTheme;
  /** Makes the browser fetch the images again after a change. */
  version: number;
  /** Where the rows lead. */
  links: string[];
}

/** The card as it looks, and works, on a GitHub profile. */
export function CardPreview({ theme, version, links }: CardPreviewProps) {
  const image = (file: string, alt: string, className = "") => (
    // Made on request for one user, so there is nothing for next/image to optimise.
    // eslint-disable-next-line @next/next/no-img-element
    <img src={`/api/card/preview?file=${file}-${theme}.svg&v=${version}`} alt={alt} className={`block h-auto w-full ${className}`} />
  );
  return (
    <div className={`rounded-block p-4 md:p-8 ${PAGES[theme]}`}>
      <div className="mx-auto flex max-w-[840px] flex-col">
        {image("skyline", "Preview of your card: a city with a lit window for each merged pull request", "aspect-[840/440]")}
        {links.map((url, index) => (
          <a key={url} href={url} target="_blank" rel="noreferrer" className="block rounded-lg hover:opacity-75">
            {image(`merge-${index + 1}`, `Merged pull request: ${url.replace("https://github.com/", "")}`, "aspect-[21/1]")}
          </a>
        ))}
        {image("footer", "", "aspect-[840/36]")}
      </div>
    </div>
  );
}
