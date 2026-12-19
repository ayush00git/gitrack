// Turns the card's typeface into outlines: an image on GitHub can't load fonts.
// Run with `node scripts/build-card-glyphs.mjs` after a change of font.
import { readFileSync, writeFileSync } from "node:fs";
import opentype from "opentype.js";

const WEIGHTS = { bold: 600, medium: 500 };
const result = {};
for (const [name, weight] of Object.entries(WEIGHTS)) {
  const file = readFileSync(`node_modules/@fontsource/bricolage-grotesque/files/bricolage-grotesque-latin-${weight}-normal.woff`);
  const font = opentype.parse(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength));
  const scale = 1000 / font.unitsPerEm;
  result[name] = {};
  for (const code of Object.keys(font.tables.cmap.glyphIndexMap).map(Number)) {
    if (code < 32) continue;
    const character = String.fromCodePoint(code);
    const path = font.charToGlyph(character).getPath(0, 0, 1000).toPathData(0);
    result[name][character] = [Math.round(font.charToGlyph(character).advanceWidth * scale), path];
  }
}
writeFileSync("src/lib/card/glyphs.json", `${JSON.stringify(result)}\n`);
