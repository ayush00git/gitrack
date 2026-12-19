import { type CardTheme, createRandom, Drawing, measure, PALETTES, round, shorten, WIDTH } from "./drawing";
import { type CardData, type CardProject, projectName } from "./types";

const HEIGHT = 440;
const GROUND = 366;
/** No spire reaches above this, to leave room for its label. */
const SKY = 92;
const MAX_BUILDINGS = 26;
const MAX_LIT = 100;
/** In a small city every building has its name. In a big one only the tallest have room. */
const SMALL_CITY = 12;
const LABELS = 4;
/** A few buildings grow a little, and then stand further apart. */
const MAX_SCALE = 1.5;

const WINDOW_PITCH = 10;
const FLOOR = 13;
const MARGIN = 9;
const GAP = 1.5;

const SCENES = {
  dark: {
    page: "#0d1117", wall: ["#171e2f", "#222b44"], box: "#202943", edge: "#56658c", ground: "#4a5880", off: "#27314a",
    far: ["#121826", "#151c2c"], haze: ["#5a4bb0", "#7a63d8", 0.34], foot: 0.55,
    lit: ["#ffc53d", "#b3a4ff", "#6fdda6"], beacon: "#ff8f70", caption: "lit",
  },
  light: {
    page: "#ffffff", wall: ["#ece9f7", "#ddd8ef"], box: "#d5cfeb", edge: "#a99fd0", ground: "#b5acd8", off: "#faf9fe",
    far: ["#f3f1fa", "#ebe7f6"], haze: ["#d5e9ff", "#c3defc", 0.6], foot: 0.35,
    lit: ["#e08a00", "#6a52d9", "#1f9d63"], beacon: "#e8623d", caption: "coloured",
  },
} as const;

type Crown = "spire" | "slant" | "mast" | "step" | "fin" | "flat";

interface Building {
  project: CardProject;
  /** From the top down: windows per floor, and floors. */
  tiers: [columns: number, floors: number][];
  crown: Crown;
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

const SMALL_CROWNS: Crown[] = ["step", "mast", "flat", "fin", "slant", "flat", "step", "mast", "flat"];
const SMALL_FLOORS = [3, 6, 4, 8, 2, 5, 7];

/** The more was merged, the grander the building. `index` varies those of the same size. */
function design(lit: number, index: number): Pick<Building, "tiers" | "crown"> {
  if (lit >= 60) return { tiers: [[4, 3], [6, 5], [9, 10]], crown: "spire" };
  if (lit >= 30) return { tiers: [[3, 3], [5, 4], [7, 8]], crown: "spire" };
  if (lit >= 10) return { tiers: [[5, lit >= 20 ? 12 : 11]], crown: index % 2 ? "slant" : "fin" };
  if (lit >= 5) return { tiers: [[2, 2], [4, 8]], crown: "mast" };
  if (lit >= 3) return { tiers: [[4, 8]], crown: "fin" };
  if (lit >= 2) return { tiers: [[3, 5 + (index % 4)]], crown: (["step", "mast", "slant", "flat"] as const)[index % 4]! };
  return {
    tiers: [[index % 3 === 0 ? 3 : 2, SMALL_FLOORS[index % SMALL_FLOORS.length]!]],
    crown: SMALL_CROWNS[index % SMALL_CROWNS.length]!,
  };
}

/** The biggest stand apart from each other, with the rest mixed in between. */
function planCity(projects: CardProject[], unit: number, colors: readonly string[], random: () => number): Building[] {
  const buildings = projects.slice(0, MAX_BUILDINGS).map((project, index): Building => {
    const lit = Math.max(1, Math.round(project.merged / unit));
    // The biggest project stands out even when it is small itself.
    const shape = index === 0 && lit < 5 ? design(5, index) : design(lit, index);
    return { project, ...shape, lit, color: colors[index % colors.length]! };
  });
  const city = buildings.slice(LABELS);
  for (let index = city.length - 1; index > 0; index--) {
    const other = Math.floor(random() * (index + 1));
    [city[index], city[other]] = [city[other]!, city[index]!];
  }
  // The caption is longer when a window stands for several PRs, so the tallest moves aside.
  [unit > 1 ? 0.52 : 0.44, unit > 1 ? 0.8 : 0.75, 0.2, 0.92].forEach((place, index) => {
    const building = buildings[index];
    if (building) city.splice(Math.round(place * city.length), 0, building);
  });
  return city;
}

const rect = (x: number, y: number, width: number, height: number, fill: string, more = "") =>
  `<rect x="${round(x)}" y="${round(y)}" width="${round(width)}" height="${round(height)}" fill="${fill}"${more}/>`;
const shape = (points: [x: number, y: number][], fill: string) =>
  `<path d="M${points.map(([x, y]) => `${round(x)} ${round(y)}`).join("L")}Z" fill="${fill}"/>`;

/** What sits on the roof, and how high it reaches above it. */
function drawCrown(crown: Crown, center: number, roof: number, width: number, scene: (typeof SCENES)[CardTheme], isBig: boolean) {
  const line = (path: string) => `<path d="${path}" stroke="${scene.edge}" stroke-width="1"/>`;
  const beacon = (y: number) =>
    isBig ? `<circle class="b" cx="${round(center)}" cy="${round(y)}" r="1.8" fill="${scene.beacon}"/>` : "";
  const at = (share: number) => center + width * share;
  switch (crown) {
    case "spire":
      return {
        height: 50,
        svg:
          shape([[at(-0.3), roof], [at(-0.16), roof - 13], [at(0.16), roof - 13], [at(0.3), roof]], "url(#wall)") +
          shape([[center - 1.6, roof - 13], [center, roof - 50], [center + 1.6, roof - 13]], scene.edge) +
          beacon(roof - 50),
      };
    case "slant": {
      const height = Math.min(22, width * 0.42);
      return {
        height,
        svg:
          shape([[at(-0.5), roof + 0.5], [at(0.5), roof - height], [at(0.5), roof + 0.5]], "url(#wall)") +
          line(`M${round(at(-0.5))} ${round(roof)}L${round(at(0.5))} ${round(roof - height)}`),
      };
    }
    case "mast":
      return {
        height: 22,
        svg: rect(at(-0.18), roof - 5, width * 0.36, 5, scene.box) + line(`M${round(center)} ${round(roof - 5)}v-17`) + beacon(roof - 22),
      };
    case "step":
      return {
        height: 9,
        svg: rect(at(-0.34), roof - 5, width * 0.68, 5.5, "url(#wall)") + rect(at(-0.18), roof - 9, width * 0.36, 4.5, scene.box),
      };
    case "fin":
      return { height: 16, svg: rect(at(0.18), roof - 16, width * 0.14, 16.5, "url(#wall)") + rect(at(0.32), roof - 16, 1, 16, scene.edge) };
    case "flat":
      return { height: 0, svg: "" };
  }
}

function drawDistance(random: () => number, lowest: number, highest: number, fill: string): string {
  let buildings = "";
  for (let x = -8; x < WIDTH; ) {
    const width = 22 + random() * 34;
    const height = lowest + random() * (highest - lowest);
    const y = GROUND - height;
    buildings += rect(x, y, width, height, fill);
    if (random() < 0.3) buildings += rect(x + width * 0.3, y - 10, width * 0.4, 10, fill);
    x += width + random() * 4;
  }
  return buildings;
}

function drawSky(theme: CardTheme, random: () => number): string {
  if (theme === "light") {
    const cloud = (x: number, y: number, scale: number) =>
      `<g transform="translate(${x} ${y}) scale(${scale})" fill="#e8eff9"><circle cx="20" cy="20" r="14"/><circle cx="40" cy="13" r="18"/><circle cx="62" cy="20" r="14"/><rect x="8" y="18" width="66" height="16" rx="8"/></g>`;
    return `<circle cx="750" cy="80" r="78" fill="url(#glow)"/><circle cx="750" cy="80" r="25" fill="#ffc53d"/>${cloud(664, 88, 0.8)}${cloud(520, 44, 0.55)}`;
  }
  let stars = "";
  for (let index = 0; index < 85; index++) {
    const twinkle = index % 6 === 0 ? ` class="b" style="animation-delay:${round(random() * 3)}s"` : "";
    stars += `<circle${twinkle} cx="${round(random() * WIDTH)}" cy="${round(random() ** 1.4 * 230)}" r="${round(0.4 + random() * 0.9)}" fill="#c9d3e6" opacity="${round(0.2 + random() * 0.6)}"/>`;
  }
  return `${stars}<circle cx="750" cy="80" r="78" fill="url(#glow)"/><circle cx="750" cy="80" r="25" fill="#ffe7b0" mask="url(#crescent)"/>`;
}

/** Each project is a building, and each lit window one of its merged PRs. */
export function drawSkyline({ login, projects }: CardData, theme: CardTheme): string {
  const drawing = new Drawing();
  const random = createRandom(23);
  const scene = SCENES[theme];
  const { ink, soft, accents } = PALETTES[theme];
  const merged = projects.reduce((total, project) => total + project.merged, 0);
  // In a very busy project, one window has to stand for several PRs.
  const unit = Math.ceil((projects[0]?.merged ?? 1) / MAX_LIT);

  const city = planCity(projects, unit, scene.lit, random);
  const widthOf = ({ tiers }: Building) => Math.max(...tiers.map(([columns]) => columns)) * WINDOW_PITCH + MARGIN;
  const widths = city.reduce((total, building) => total + widthOf(building), 0);
  const scale = Math.min(MAX_SCALE, (WIDTH - GAP * city.length) / widths);
  const gap = (WIDTH - widths * scale) / (city.length + 1);
  const floorsOf = ({ tiers }: Building) => tiers.reduce((total, [, floors]) => total + floors, 0);
  const floor = Math.min(FLOOR, (GROUND - SKY - 84) / Math.max(1, ...city.map(floorsOf)));
  const pitch = WINDOW_PITCH * scale;

  let walls = "";
  let windows = "";
  let glow = "";
  let left = gap;
  let order = 0;
  const boxes: (Box & { building: Building; roof: number })[] = [];
  for (const building of city) {
    const { tiers, crown, project, color } = building;
    const width = widthOf(building) * scale;
    const center = left + width / 2;
    const heights = tiers.map(([, floors], index) => floors * floor + (index === tiers.length - 1 ? 16 : 9));
    const total = tiers.reduce((sum, [columns, floors]) => sum + columns * floors, 0);
    const lit = new Set<number>();
    while (lit.size < Math.min(building.lit, total)) lit.add(Math.floor(random() * total));

    let top = GROUND - heights.reduce((sum, height) => sum + height, 0);
    const roof = top;
    const topWidth = (tiers[0]![0] * WINDOW_PITCH + MARGIN) * scale;
    const onRoof = drawCrown(crown, center, roof, topWidth, scene, project.merged > 2);
    walls += onRoof.svg;
    let index = 0;
    tiers.forEach(([columns, floors], tier) => {
      const tierWidth = (columns * WINDOW_PITCH + MARGIN) * scale;
      const tierLeft = center - tierWidth / 2;
      const height = tier === tiers.length - 1 ? GROUND - top : heights[tier]!;
      walls += rect(tierLeft, top, tierWidth, height, "url(#wall)");
      // Moonlight, or the sun, on the edges that face it.
      walls += rect(tierLeft + tierWidth - 1, top, 1, height, scene.edge, ' opacity=".75"');
      walls += rect(tierLeft, top, tierWidth, 1, scene.edge, ' opacity=".8"');
      for (let cell = 0; cell < columns * floors; cell++) {
        const x = tierLeft + (MARGIN / 2) * scale + (cell % columns) * pitch + pitch * 0.18;
        const y = top + 7 + Math.floor(cell / columns) * floor;
        const isLit = lit.has(index++);
        const size = [pitch * 0.62, floor * 0.58] as const;
        if (isLit) {
          const delay = round(Math.min(order++, 120) * 0.18) / 10;
          windows += rect(x, y, ...size, color, ` rx=".8" class="w${random() < 0.12 ? " t" : ""}" style="animation-delay:${delay}s"`);
          glow += rect(x, y, ...size, color);
        } else windows += rect(x, y, ...size, scene.off, ' rx=".8"');
      }
      top += heights[tier]!;
    });
    boxes.push({ building, roof: roof - onRoof.height, left, right: left + width, top: roof - onRoof.height, bottom: GROUND });
    left += width + gap;
  }

  const caption =
    merged === 0
      ? "The city lights up with the first merged pull request"
      : merged === 1
        ? `The ${scene.caption} window is the first of many`
        : `Every ${scene.caption} window is ${unit === 1 ? "one" : `about ${unit}`} of them`;

  // Names and counts for the biggest, where there is room above the roof.
  let labels = "";
  const taken: Box[] = [{ left: 0, right: measure(caption, 16, "medium") + 8, top: 0, bottom: 72 }];
  const isSmall = city.length <= SMALL_CITY;
  const biggest = [...boxes].sort((a, b) => b.building.lit - a.building.lit);
  for (const { building, roof, left: wallLeft, right: wallRight } of biggest.slice(0, isSmall ? SMALL_CITY : LABELS)) {
    const { name, merged: count } = building.project;
    const title = projectName(name);
    const middle = (wallLeft + wallRight) / 2;
    const place = (text: string) => {
      const width = Math.max(measure(text, 15), 56);
      const center = Math.min(WIDTH - width / 2, Math.max(width / 2, middle));
      return { text, center, width, left: center - width / 2 - 3, right: center + width / 2 + 3, top: roof - 42, bottom: roof - 4 };
    };
    const isFree = (box: Box) => ![...taken, ...boxes].some((other) => overlaps(box, other));
    // The whole name if there is room, or else as much as fits above its own building.
    const label = [place(title), place(shorten(title, wallRight - wallLeft + gap * 0.8, 15))].find(isFree);
    if (!label || label.width > 260) continue;
    taken.push(label);
    const accent = accents[(scene.lit as readonly string[]).indexOf(building.color)] ?? ink;
    labels += drawing.text(label.text, label.center, roof - 26, { size: 15, fill: ink, align: "middle" });
    labels += drawing.text(`${count.toLocaleString("en")} merged`, label.center, roof - 8, { size: 13, fill: accent, weight: "medium", align: "middle" });
  }

  let ripples = "";
  for (let y = GROUND + 6, step = 0; y < HEIGHT; y += 4 + step * 0.5, step++) {
    ripples += rect(0, y, WIDTH, 1 + step * 0.12, scene.page, ' opacity=".65"');
  }
  const body =
    drawSky(theme, random) +
    drawing.text(`${merged.toLocaleString("en")} merged`, 0, 40, { size: 40, fill: ink }) +
    drawing.text(caption, 0, 66, { size: 16, fill: soft, weight: "medium" }) +
    `<g mask="url(#sides)">${rect(0, 130, WIDTH, GROUND - 130, "url(#haze)")}${drawDistance(random, 90, 200, scene.far[0])}${drawDistance(random, 50, 140, scene.far[1])}` +
    `<g id="city">${walls}${windows}</g>${rect(0, GROUND - 70, WIDTH, 70, "url(#foot)")}` +
    (theme === "dark" ? `<g class="g" filter="url(#blur)" opacity=".5">${glow}</g>` : "") +
    `${rect(0, GROUND, WIDTH, 1.2, scene.ground)}<g mask="url(#water)"><use href="#city" transform="translate(0 ${2 * GROUND}) scale(1 -1)"/></g>${ripples}</g>${labels}`;

  const gradient = (id: string, isVertical: boolean, stops: [offset: number, color: string, opacity?: number][]) =>
    `<linearGradient id="${id}"${isVertical ? ' x2="0" y2="1"' : ""}>${stops
      .map(([offset, color, opacity = 1]) => `<stop offset="${offset}" stop-color="${color}" stop-opacity="${opacity}"/>`)
      .join("")}</linearGradient>`;
  const defs =
    gradient("wall", false, [[0, scene.wall[0]], [1, scene.wall[1]]]) +
    gradient("haze", true, [[0, scene.haze[0], 0], [1, scene.haze[1], scene.haze[2]]]) +
    gradient("foot", true, [[0, scene.page, 0], [1, scene.page, scene.foot]]) +
    gradient("edges", false, [[0, "#000"], [0.05, "#fff"], [0.95, "#fff"], [1, "#000"]]) +
    gradient("depth", true, [[0, "#fff", 0.5], [1, "#fff", 0]]) +
    `<radialGradient id="glow"><stop stop-color="#ffc53d" stop-opacity=".24"/><stop offset="1" stop-color="#ffc53d" stop-opacity="0"/></radialGradient>` +
    `<mask id="sides"><rect width="${WIDTH}" height="${HEIGHT}" fill="url(#edges)"/></mask>` +
    `<mask id="water"><rect y="${GROUND}" width="${WIDTH}" height="${HEIGHT - GROUND}" fill="url(#depth)"/></mask>` +
    `<mask id="crescent"><rect width="${WIDTH}" height="200" fill="#fff"/><circle cx="762" cy="73" r="22"/></mask>` +
    `<filter id="blur" x="-5%" y="-5%" width="110%" height="110%"><feGaussianBlur stdDeviation="3.2"/></filter>`;
  const css =
    `.w{animation:on .6s backwards}@keyframes on{from{fill:${scene.off}}}` +
    ".t{animation:on .6s backwards,dim 6s 3s infinite}@keyframes dim{0%,93%,100%{opacity:1}96%{opacity:.3}}" +
    ".b{animation:blink 2.8s infinite}@keyframes blink{50%{opacity:.25}}" +
    ".g{animation:glow 2.4s .4s backwards}@keyframes glow{from{opacity:0}}";
  const count = projects.length === 1 ? "1 project" : `${projects.length} projects`;
  return drawing.svg({ height: HEIGHT, label: `${merged} pull requests by ${login} merged into ${count}`, css, defs, body });
}
