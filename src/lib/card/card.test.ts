import { describe, expect, it } from "vitest";
import { escapeXml, measure, shorten } from "./drawing";
import { drawCardFile } from "./files";
import { plainTitle } from "./rows";
import { cardSnippet, MERGES } from "./snippet";
import type { CardData } from "./types";

const project = (name: string, merged: number, title = "Fix it") => ({
  name,
  merged,
  title,
});
const card = (...projects: ReturnType<typeof project>[]): CardData => ({
  login: "ann",
  projects: projects.map(({ name, merged }) => ({ name, merged })).sort((a, b) => b.merged - a.merged),
  recent: projects
    .slice(0, MERGES)
    .map(({ name, title }) => ({ project: name, number: 7, title, url: `https://github.com/${name}/pull/7` })),
});
const litWindows = (svg: string) => svg.match(/class="w/g)?.length ?? 0;
const draw = (file: string, data: CardData) => drawCardFile(file, data)!;

describe("skyline", () => {
  it.each(["dark", "light"])("lights one window for each merged PR (%s)", (theme) => {
    expect(litWindows(draw(`skyline-${theme}.svg`, card(project("a/big", 44), project("b/mid", 17), project("c/one", 1))))).toBe(62);
  });

  it("works for nobody's and everybody's work", () => {
    expect(litWindows(draw("skyline-dark.svg", card()))).toBe(0);
    const many = Array.from({ length: 300 }, (_, index) => project(`org/repo-${index}`, 1 + ((index * 37) % 5_000)));
    const svg = draw("skyline-dark.svg", card(...many));
    // GitHub shows images of up to 5 MB.
    expect(svg.length).toBeLessThan(800_000);
    expect(svg).not.toMatch(/NaN|Infinity|undefined/);
  });

  it("says how many were merged into the biggest projects", () => {
    const labels = (data: CardData) => (draw("skyline-dark.svg", data).match(/<g transform="translate\(/g) ?? []).length;
    // A name and a count for each of the two.
    expect(labels(card(project("a/big", 44), project("b/mid", 17)))).toBe(labels(card()) + 4);
  });

  it("keeps the label of a very busy project clear of the caption", () => {
    for (const theme of ["dark", "light"]) {
      const many = Array.from({ length: 60 }, (_, index) => project(`org/repo-${index}`, Math.round(2_400 / (index + 1))));
      const svg = draw(`skyline-${theme}.svg`, card(...many));
      // Headline and caption, then four labels of two lines each.
      expect(svg.match(/<g transform="translate\([\d.]+ [\d.]+\) scale\(0\.01[35]\)"/g)).toHaveLength(8);
    }
  });

  it("looks the same every time", () => {
    const data = card(project("a/b", 5));
    expect(draw("skyline-dark.svg", data)).toBe(draw("skyline-dark.svg", data));
  });
});

describe("rows", () => {
  it("keeps markup in titles as text", () => {
    const svg = draw("merge-1-dark.svg", card(project("a/b", 1, `feat: 中文 </svg><script>alert("1")</script> & \u0000`)));
    expect(svg).not.toContain("<script>");
    expect(svg).not.toContain("\u0000");
    expect(svg.match(/<\/svg>/g)).toHaveLength(1);
  });

  it("takes no room for a PR that isn't there", () => {
    expect(draw("merge-2-dark.svg", card(project("a/b", 1)))).toContain('viewBox="0 0 840 1"');
  });

  it("drops the prefix of conventional commits only", () => {
    expect(plainTitle("fix(api)!: handle nulls")).toBe("Handle nulls");
    expect(plainTitle("start.sh: skip it")).toBe("Start.sh: skip it");
    expect(plainTitle("fix:")).toBe("Fix:");
  });
});

it("knows no other files", () => {
  for (const file of ["", "skyline.svg", "merge-0-dark.svg", "merge-6-dark.svg", "skyline-blue.svg", "../skyline-dark.svg"]) {
    expect(drawCardFile(file, card())).toBeNull();
  }
});

it("shortens text to fit, without splitting characters", () => {
  const text = shorten("😀".repeat(50), 100, 10);
  expect(measure(text, 10)).toBeLessThanOrEqual(100);
  expect(text).toMatch(/^(😀)+…$/u);
  expect(escapeXml(`<a b="c">&'`)).toBe("&#60;a b=&#34;c&#34;&#62;&#38;&#39;");
});

it("gives every link in the snippet its own image for both themes", () => {
  const snippet = cardSnippet("https://gitrack.test", "ann");
  expect(snippet.match(/<a href="https:\/\/gitrack\.test\/card\/ann\/open\/[1-5]">/g)).toHaveLength(MERGES);
  expect(snippet.match(/-dark\.svg/g)).toHaveLength(MERGES + 2);
  expect(snippet.match(/-light\.svg/g)).toHaveLength(MERGES + 2);
});
