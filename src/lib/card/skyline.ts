import { type CardTheme, createRandom, Drawing, measure, PALETTES, round, WIDTH } from "./drawing";
import { type CardData, type CardProject, projectName } from "./types";

const HEIGHT = 420;
const GROUND = 350;
/** No roof above this, to keep the headline and the plane clear. */
const HIGHEST_ROOF = 150;
const MAX_BUILDINGS = 26;
const MAX_LIT = 150;
const LABELS = 4;

const SCENES = {
  dark: {
    wall: ["#1d2538", "#151c2b"], edge: "#3a4663", off: "#232c42", distant: "#141b29", haze: "#6a56c8", hazeOpacity: 0.34,
    lit: ["#ffc53d", "#b3a4ff", "#6fdda6"], beacon: "#ff8f70", caption: "lit",
  },
  light: {
    wall: ["#e9e6f5", "#dedaf0"], edge: "#bdb5dc", off: "#f7f6fc", distant: "#f1eff9", haze: "#cfe6ff", hazeOpacity: 0.7,
    lit: ["#e08a00", "#6a52d9", "#1f9d63"], beacon: "#e8623d", caption: "coloured",
  },
} as const;

interface Building {
  project: CardProject | null;
  columns: number;
  rows: number;
  lit: number;
  color: string;
}

interface Box {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

const overlaps = (a: Box, b: Box) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

function sizeOf(lit: number, random: () => number): { columns: number; rows: number } {
  if (lit >= 90) return { columns: 10, rows: 17 };
  if (lit >= 30) return { columns: lit > 60 ? 8 : 6, rows: 14 };
  if (lit >= 10) return { columns: 5, rows: lit > 20 ? 11 : 10 };
  if (lit >= 5) return { columns: 4, rows: 9 };
  if (lit >= 3) return { columns: 4, rows: 7 };
  if (lit >= 2) return { columns: 3, rows: 4 + Math.floor(random() * 3) };
  return { columns: 2, rows: 2 + Math.floor(random() * 4) };
}

/** The tallest stand apart from each other, with the small ones in between, and dark ones where there are few. */
function planCity(projects: CardProject[], unit: number, lit: readonly string[], random: () => number): Building[] {
  const buildings = projects.slice(0, MAX_BUILDINGS).map((project, index): Building => {
    const windows = Math.max(1, Math.round(project.merged / unit));
    const size = sizeOf(windows, random);
    // The biggest project stands out even when it is small itself.
    if (index === 0) size.rows = Math.max(size.rows, 9);
    return { project, ...size, lit: windows, color: lit[index % lit.length]! };
  });
  const city = buildings.slice(LABELS);
  while (city.length < 14 - Math.min(LABELS, buildings.length)) {
    city.push({ project: null, columns: 2 + Math.floor(random() * 2), rows: 2 + Math.floor(random() * 5), lit: 0, color: "" });
  }
  for (let index = city.length - 1; index > 0; index--) {
    const other = Math.floor(random() * (index + 1));
    [city[index], city[other]] = [city[other]!, city[index]!];
  }
  [0.42, 0.72, 0.16, 0.93].forEach((place, index) => {
    const building = buildings[index];
    if (building) city.splice(Math.round(place * city.length), 0, building);
  });
  return city;
}

function drawSky(theme: CardTheme, random: () => number): string {
  let sky = "";
  if (theme === "dark") {
    for (let index = 0; index < 70; index++) {
      const twinkle = index % 5 === 0 ? ` class="b" style="animation-delay:${round(random() * 3)}s"` : "";
      sky += `<circle${twinkle} cx="${round(random() * WIDTH)}" cy="${round(random() * 190)}" r="${round(0.5 + random() * 1.1)}" fill="#c9d3e6" opacity="${round(0.25 + random() * 0.6)}"/>`;
    }
    return `${sky}<circle cx="740" cy="84" r="84" fill="url(#glow)"/><circle cx="740" cy="84" r="27" fill="#ffe2a0" mask="url(#crescent)"/>`;
  }
  const cloud = (x: number, y: number, scale: number) =>
    `<g transform="translate(${x} ${y}) scale(${scale})" fill="#e8eef7"><circle cx="20" cy="20" r="14"/><circle cx="40" cy="13" r="18"/><circle cx="62" cy="20" r="14"/><rect x="8" y="18" width="66" height="16" rx="8"/></g>`;
  return `<circle cx="740" cy="84" r="84" fill="url(#glow)"/><circle cx="740" cy="84" r="27" fill="#ffc53d"/>${cloud(640, 92, 0.9)}${cloud(560, 118, 0.6)}${cloud(40, 126, 0.75)}`;
}

/** A plane that tows the latest merged PR across the sky. */
function drawPlane(drawing: Drawing, theme: CardTheme, text: string): string {
  const [paper, ink] = theme === "dark" ? ["#f0f3f6", "#17141f"] : ["#17141f", "#ffffff"];
  const width = round(measure(text, 14) + 24);
  return `<g class="plane"><path d="M0 0h16" stroke="#7d8799"/><rect x="16" y="-13" width="${width}" height="26" rx="4" fill="${paper}"/>${drawing.text(text, 28, 5, { size: 14, fill: ink })}<g transform="translate(-34 0)"><path d="M0 0c4-5 12-6 22-6l8-8h5l-3 9 2 5-2 4H12C5 4 1 3 0 0z" fill="#ff8f70"/><path d="M12 0l10 9h5l-5-9z" fill="#c8553a"/></g></g>`;
}

/** Each project is a building, and each lit window one of its merged PRs. */
export function drawSkyline({ login, projects, recent }: CardData, theme: CardTheme): string {
  const drawing = new Drawing();
  const random = createRandom(7);
  const scene = SCENES[theme];
  const { ink, soft } = PALETTES[theme];
  const merged = projects.reduce((total, project) => total + project.merged, 0);
  // In a very busy project, one window has to stand for several PRs.
  const unit = Math.ceil((projects[0]?.merged ?? 1) / MAX_LIT);

  const city = planCity(projects, unit, scene.lit, random);
  const pitch = WIDTH / city.reduce((total, { columns }) => total + columns + 1.35, 0);
  const tallest = Math.max(...city.map(({ rows }) => rows));
  const floor = Math.min(pitch * 1.38, (GROUND - HIGHEST_ROOF) / (tallest + 1.2));

  let distant = "";
  for (let x = -10; x < WIDTH; ) {
    const width = 26 + random() * 44;
    const height = 60 + random() * 120;
    distant += `<rect x="${round(x)}" y="${round(GROUND - height)}" width="${round(width)}" height="${round(height)}" fill="${scene.distant}"/>`;
    x += width + random() * 6;
  }

  let buildings = "";
  let left = 0;
  let order = 0;
  const boxes: (Box & { building: Building })[] = [];
  for (const building of city) {
    const { columns, rows, color } = building;
    const width = (columns + 1.35) * pitch - 2;
    const height = rows * floor + pitch * 1.5;
    const top = GROUND - height;
    boxes.push({ building, left, right: left + width, top, bottom: GROUND });
    buildings += `<rect x="${round(left)}" y="${round(top)}" width="${round(width)}" height="${round(height)}" rx="3" fill="url(#wall)"/><rect x="${round(left)}" y="${round(top)}" width="${round(width)}" height="1.5" fill="${scene.edge}"/>`;

    const windows = columns * rows;
    const lit = new Set<number>();
    while (lit.size < Math.min(building.lit, windows)) lit.add(Math.floor(random() * windows));
    for (let index = 0; index < windows; index++) {
      const isLit = lit.has(index);
      const x = round(left + pitch * 0.68 + (index % columns) * pitch);
      const y = round(top + pitch * 0.8 + Math.floor(index / columns) * floor);
      const animation = isLit ? ` class="w" style="animation-delay:${round(Math.min(order++, 120) * 0.2) / 10}s"` : "";
      buildings += `<rect${animation} x="${x}" y="${y}" width="${round(pitch * 0.62)}" height="${round(floor * 0.62)}" rx="1.2" fill="${isLit ? color : scene.off}"/>`;
    }
    left += width + 2;
  }

  // Names for the biggest, where there is room above the roof.
  let labels = "";
  const taken: Box[] = [];
  const biggest = boxes.filter(({ building }) => building.project).sort((a, b) => b.building.lit - a.building.lit);
  for (const { building, left: wallLeft, right: wallRight, top } of biggest.slice(0, LABELS)) {
    const { name, latest } = building.project!;
    const title = projectName(name);
    const width = measure(title, 15);
    const roof = (wallLeft + wallRight) / 2;
    const center = Math.min(WIDTH - width / 2, Math.max(width / 2, roof));
    const box = { left: center - width / 2 - 6, right: center + width / 2 + 6, top: top - 56, bottom: top - 4 };
    if (width > 260 || [...taken, ...boxes].some((other) => overlaps(box, other))) continue;
    taken.push(box);
    labels += `<rect x="${round(roof - 0.75)}" y="${round(top - 18)}" width="1.5" height="18" fill="${scene.edge}"/><circle class="b" cx="${round(roof)}" cy="${round(top - 18)}" r="2.4" fill="${scene.beacon}"/>`;
    labels += drawing.text(title, center, top - (latest ? 42 : 26), { size: 15, fill: ink, align: "middle" });
    if (latest) {
      const accent = PALETTES[theme].accents[scene.lit.indexOf(building.color as never)] ?? ink;
      labels += drawing.text(`#${latest.number}`, center, top - 26, { size: 13, fill: accent, align: "middle" });
    }
  }

  const caption =
    merged === 0
      ? "The city lights up with the first merged pull request"
      : merged === 1
        ? `The ${scene.caption} window is the first of many`
        : `Every ${scene.caption} window is ${unit === 1 ? "one" : `about ${unit}`} of them`;
  const newest = recent[0];
  const banner = newest && [newest.name, projectName(newest.name)].map((name) => `${name} #${newest.latest.number}`);
  // It has to fit between the caption and the moon.
  const fitting = banner?.find((text) => measure(text, 14) < 230);
  const plane = fitting ? drawPlane(drawing, theme, fitting) : "";
  const body =
    drawSky(theme, random) +
    drawing.text(`${merged.toLocaleString("en")} merged`, 0, 40, { size: 40, fill: ink }) +
    drawing.text(caption, 0, 66, { size: 16, fill: soft, weight: "medium" }) +
    plane +
    `<g mask="url(#sides)"><rect y="150" width="${WIDTH}" height="${GROUND - 150}" fill="url(#haze)"/>${distant}<g id="city">${buildings}</g><rect y="${GROUND}" width="${WIDTH}" height="1.5" fill="${scene.edge}"/><g mask="url(#water)"><use href="#city" transform="translate(0 ${2 * GROUND}) scale(1 -1)"/></g></g>` +
    labels;

  const fade = (id: string, direction: string, stops: string) => `<linearGradient id="${id}" ${direction}>${stops}</linearGradient>`;
  const stop = (offset: number, color: string, opacity = 1) => `<stop offset="${offset}" stop-color="${color}" stop-opacity="${opacity}"/>`;
  const down = 'x2="0" y2="1"';
  const defs =
    fade("wall", down, stop(0, scene.wall[0]) + stop(1, scene.wall[1])) +
    fade("haze", down, stop(0, scene.haze, 0) + stop(1, scene.haze, scene.hazeOpacity)) +
    fade("depth", down, stop(0, "#fff", 0.34) + stop(1, "#fff", 0)) +
    fade("edges", "", stop(0, "#000") + stop(0.05, "#fff") + stop(0.95, "#fff") + stop(1, "#000")) +
    `<radialGradient id="glow">${stop(0, "#ffc53d", theme === "dark" ? 0.22 : 0.3)}${stop(1, "#ffc53d", 0)}</radialGradient>` +
    `<mask id="water"><rect y="${GROUND}" width="${WIDTH}" height="${HEIGHT - GROUND}" fill="url(#depth)"/></mask>` +
    `<mask id="sides"><rect width="${WIDTH}" height="${HEIGHT}" fill="url(#edges)"/></mask>` +
    `<mask id="crescent"><rect width="${WIDTH}" height="200" fill="#fff"/><circle cx="752" cy="77" r="24" fill="#000"/></mask>`;
  // The plane is in view when the animation starts, for viewers that show only the first frame.
  const css =
    `.w{animation:on .5s backwards}@keyframes on{from{fill:${scene.off}}}` +
    ".b{animation:blink 2.6s infinite}@keyframes blink{50%{opacity:.2}}" +
    ".plane{transform:translate(432px,62px);animation:fly 70s linear infinite}" +
    "@keyframes fly{from{transform:translate(432px,62px)}60%{transform:translate(-360px,48px)}60.01%{transform:translate(900px,72px)}to{transform:translate(432px,62px)}}";
  const count = projects.length === 1 ? "1 project" : `${projects.length} projects`;
  return drawing.svg({ height: HEIGHT, label: `${merged} pull requests by ${login} merged into ${count}`, css, defs, body });
}
