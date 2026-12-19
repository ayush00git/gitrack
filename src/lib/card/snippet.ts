/** How many merged PRs a card lists. The snippet people paste has this many links, so it can't shrink. */
export const MERGES = 5;

/** What people paste into their README. It never has to change: images and links follow the data. */
export function cardSnippet(origin: string, login: string): string {
  const base = `${origin}/card/${login}`;
  const image = (name: string, alt: string) =>
    `<picture><source media="(prefers-color-scheme: dark)" srcset="${base}/${name}-dark.svg"><img src="${base}/${name}-light.svg" width="100%" alt="${alt}"></picture>`;
  return [
    `<a href="${origin}">${image("skyline", `Pull requests merged by ${login}`)}</a>`,
    ...Array.from({ length: MERGES }, (_, index) => `<a href="${base}/open/${index + 1}">${image(`merge-${index + 1}`, `Merged pull request ${index + 1}`)}</a>`),
    `<a href="${origin}">${image("footer", "Made with gitrack")}</a>`,
  ].join("\n");
}
