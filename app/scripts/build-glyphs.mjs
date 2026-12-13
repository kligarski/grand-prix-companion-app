// Writes src/ar/glyphs.json: the outlines of the characters the 3D views draw text with, from the
// app's display font (Saira SemiCondensed Bold). Text in the 3D views is geometry built from these:
// neither three.js on expo-gl nor ViroReact can draw text in a font the app brings along.
//
//   node scripts/build-glyphs.mjs
//
// Only needed when the font or the characters change.

import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import opentype from "opentype.js";

const FONT = fileURLToPath(new URL("../assets/fonts/SairaSemiCondensed-Bold.ttf", import.meta.url));
const OUTPUT = fileURLToPath(new URL("../src/ar/glyphs.json", import.meta.url));

/** Printable ASCII, and the dashes and dot the app's labels use. */
const CHARACTERS = [...Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i)), "–", "−", "·"];

const font = opentype.parse(readFileSync(FONT).buffer);

/**
 * The outline in three.js's typeface format (what `Font` from three/addons reads): "m x y" moves,
 * "l x y" draws a line, "q x y cx cy" a quadratic curve to x y through control point cx cy, and
 * "b x y c1x c1y c2x c2y" a cubic one. In font units, y up.
 */
function outline(glyph) {
  return glyph.path.commands
    .map((command) => {
      switch (command.type) {
        case "M":
          return `m ${command.x} ${command.y}`;
        case "L":
          return `l ${command.x} ${command.y}`;
        case "Q":
          return `q ${command.x} ${command.y} ${command.x1} ${command.y1}`;
        case "C":
          return `b ${command.x} ${command.y} ${command.x1} ${command.y1} ${command.x2} ${command.y2}`;
        default:
          // "Z": three.js closes every contour itself.
          return null;
      }
    })
    .filter(Boolean)
    .join(" ");
}

const glyphs = {};
for (const character of CHARACTERS) {
  const glyph = font.charToGlyph(character);
  if (!glyph || glyph.index === 0) throw new Error(`The font has no "${character}"`);
  // Font units are y-up already; opentype.js's `path` is y-down for drawing on a canvas.
  glyph.path = glyph.getPath(0, 0, font.unitsPerEm);
  for (const command of glyph.path.commands) {
    for (const key of ["y", "y1", "y2"]) if (key in command) command[key] = -command[key];
  }
  const { x1, x2 } = glyph.getBoundingBox();
  glyphs[character] = { ha: glyph.advanceWidth, x_min: x1, x_max: x2, o: outline(glyph) };
}

const { head, post, os2 } = font.tables;
const data = {
  familyName: font.getEnglishName("fullName"),
  resolution: font.unitsPerEm,
  ascender: font.ascender,
  descender: font.descender,
  /** Height of the capital letters, for centring a line of them. */
  capHeight: os2.sCapHeight,
  underlinePosition: post.underlinePosition,
  underlineThickness: post.underlineThickness,
  boundingBox: { xMin: head.xMin, xMax: head.xMax, yMin: head.yMin, yMax: head.yMax },
  glyphs,
};

writeFileSync(OUTPUT, `${JSON.stringify(data)}\n`);
console.log(`Wrote ${CHARACTERS.length} glyphs to ${OUTPUT}`);
