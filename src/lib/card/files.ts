import type { CardTheme } from "./drawing";
import { drawFooter, drawMerge, drawNothing } from "./rows";
import { drawSkyline } from "./skyline";
import { MERGES } from "./snippet";
import type { CardData } from "./types";

const FILE = /^(skyline|footer|merge-([1-9]))-(dark|light)\.svg$/;

/** The image with this name, or null when there is none. */
export function drawCardFile(file: string, data: CardData): string | null {
  const [, kind, number, theme] = FILE.exec(file) ?? [];
  if (!kind) return null;
  if (kind === "skyline") return drawSkyline(data, theme as CardTheme);
  if (kind === "footer") return drawFooter(data, theme as CardTheme);
  const index = Number(number) - 1;
  if (index >= MERGES) return null;
  const merge = data.recent[index];
  return merge ? drawMerge(merge, index, theme as CardTheme) : drawNothing();
}

export const isCardFile = (file: string) => FILE.test(file);
