import glyphs from "./glyphs.json";

export const WIDTH = 840;

export type CardTheme = "dark" | "light";

type Weight = "bold" | "medium";
type Align = "start" | "middle" | "end";

const OUTLINES = glyphs as unknown as Record<Weight, Record<string, [advance: number, path: string] | undefined>>;

/** The two pages of GitHub that a card sits on, and inks that read well there. */
export const PALETTES = {
  dark: { ink: "#f0f3f6", soft: "#9198a1", accents: ["#ffc53d", "#b3a4ff", "#6fdda6"], logo: ["#ffc53d", "#b3a4ff", "#6fdda6"] },
  light: { ink: "#17141f", soft: "#59636e", accents: ["#a86200", "#5b45c9", "#157a4b"], logo: ["#ffc53d", "#b3a4ff", "#6fdda6"] },
} as const;

export const round = (value: number) => Math.round(value * 10) / 10;

export function escapeXml(text: string): string {
  return text
    // Characters that XML doesn't allow at all would make the whole image invalid.
    .replace(/[^\t\n\r\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu, "")
    .replace(/[&<>"']/g, (character) => `&#${character.charCodeAt(0)};`);
}

/** The outline font covers Latin. Anything else is left to the viewer's own fonts. */
const hasOutlines = (text: string, weight: Weight) => [...text].every((character) => OUTLINES[weight][character]);

export function measure(text: string, size: number, weight: Weight = "bold"): number {
  let width = 0;
  for (const character of text) {
    // Without an outline the real width is unknown: most such scripts are about as wide as high.
    width += OUTLINES[weight][character]?.[0] ?? 1000;
  }
  return (width * size) / 1000;
}

/** Shortens text with an ellipsis until it fits. */
export function shorten(text: string, maxWidth: number, size: number, weight: Weight = "bold"): string {
  if (measure(text, size, weight) <= maxWidth) return text;
  const characters = [...text];
  while (characters.length > 0 && measure(`${characters.join("")}…`, size, weight) > maxWidth) characters.pop();
  return `${characters.join("").trimEnd()}…`;
}

interface TextOptions {
  size: number;
  fill: string;
  weight?: Weight;
  align?: Align;
}

/** Collects the letters an image uses, so that each outline is in the file once. */
export class Drawing {
  private readonly used = new Map<string, string>();

  text(text: string, x: number, y: number, { size, fill, weight = "bold", align = "start" }: TextOptions): string {
    const width = measure(text, size, weight);
    const left = round(align === "end" ? x - width : align === "middle" ? x - width / 2 : x);
    if (!hasOutlines(text, weight)) {
      return `<text x="${left}" y="${round(y)}" font-family="system-ui,sans-serif" font-size="${size}" font-weight="${weight === "bold" ? 600 : 500}" fill="${fill}">${escapeXml(text)}</text>`;
    }
    let offset = 0;
    let letters = "";
    for (const character of text) {
      const [advance, path] = OUTLINES[weight][character]!;
      if (path) {
        const id = `${weight[0]}${character.codePointAt(0)}`;
        this.used.set(id, path);
        letters += `<use href="#${id}" x="${offset}"/>`;
      }
      offset += advance;
    }
    return `<g transform="translate(${left} ${round(y)}) scale(${size / 1000})" fill="${fill}">${letters}</g>`;
  }

  /** The finished image. `label` is for screen readers. */
  svg({ height, label, css = "", defs = "", body }: { height: number; label: string; css?: string; defs?: string; body: string }) {
    const outlines = [...this.used].map(([id, path]) => `<path id="${id}" d="${path}"/>`).join("");
    const style = css && `<style>${css}@media(prefers-reduced-motion:reduce){*{animation:none!important}}</style>`;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${WIDTH} ${height}" width="${WIDTH}" height="${height}" role="img" aria-label="${escapeXml(label)}">${style}<defs>${outlines}${defs}</defs>${body}</svg>`;
  }
}

/** The same sequence for the same seed, so a card doesn't change its look between two requests. */
export function createRandom(seed: number): () => number {
  let state = seed | 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
