import { type CardTheme, Drawing, measure, PALETTES, round, shorten, WIDTH } from "./drawing";
import { type CardData, projectName } from "./types";

const ROW_HEIGHT = 40;

/** "fix(api): handle nulls" reads better as "Handle nulls". */
export function plainTitle(title: string): string {
  const text = title.replace(/^\w+(\([^)]*\))?!?:\s+(?=\S)/, "");
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** One merged PR. A separate image for each, because GitHub gives an image only one link. */
export function drawMerge(merge: CardData["recent"][number], index: number, theme: CardTheme): string {
  const drawing = new Drawing();
  const { ink, soft, accents } = PALETTES[theme];
  const color = accents[index % accents.length]!;
  const number = `#${merge.latest.number}`;
  const project = shorten(projectName(merge.name), 260, 16);
  const projectX = 34 + measure(number, 16) + 12;
  const titleX = projectX + measure(project, 16) + 16;
  const title = shorten(plainTitle(merge.latest.title), WIDTH - titleX - 34, 15, "medium");
  const body =
    `<circle cx="10" cy="20" r="10" fill="${color}" opacity=".2"/><circle cx="10" cy="20" r="5" fill="${color}"/>` +
    drawing.text(number, 34, 26, { size: 16, fill: color }) +
    drawing.text(project, projectX, 26, { size: 16, fill: ink }) +
    drawing.text(title, titleX, 26, { size: 15, fill: soft, weight: "medium" }) +
    `<path d="M${WIDTH - 14} 14h8v8M${WIDTH - 6} 14l-11 11" fill="none" stroke="${soft}" stroke-width="1.8" stroke-linecap="round"/>`;
  return drawing.svg({ height: ROW_HEIGHT, label: `${projectName(merge.name)} ${number}: ${merge.latest.title}`, body });
}

/** For a person with fewer merged PRs than rows: takes up no room. */
export const drawNothing = () => new Drawing().svg({ height: 1, label: "", body: "" });

/** Who it is, and where the card comes from. */
export function drawFooter({ login, projects }: CardData, theme: CardTheme): string {
  const drawing = new Drawing();
  const { soft, logo } = PALETTES[theme];
  const count = projects.length === 1 ? "1 project" : `${projects.length} projects`;
  const x = round(WIDTH - measure("gitrack", 15) - 26);
  const bars = [20, 14, 8].map((width, index) => `<rect y="${index * 8}" width="${width}" height="5" rx="2.5" fill="${logo[index]}"/>`);
  const body =
    drawing.text(`@${login}, in ${count}`, 0, 25, { size: 15, fill: soft, weight: "medium" }) +
    `<g transform="translate(${x} 10) scale(.85)">${bars.join("")}</g>` +
    drawing.text("gitrack", WIDTH, 25, { size: 15, fill: soft, align: "end" });
  return drawing.svg({ height: 36, label: `Made with gitrack`, body });
}
