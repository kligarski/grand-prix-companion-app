import * as THREE from "three";
import { Font, type FontData } from "three/examples/jsm/loaders/FontLoader.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

import glyphData from "./glyphs.json";

// Text in the 3D views, as flat geometry in the app's display font. Neither three.js on expo-gl nor
// ViroReact can draw text in a font the app brings along (Viro's text only finds system fonts), so
// both build it from the font's outlines in glyphs.json (see scripts/build-glyphs.mjs).

const data = glyphData as unknown as FontData & { capHeight: number };
const font = new Font(data);

/** How many segments each curve of a letter gets. Labels are small, so a few are enough. */
const CURVE_SEGMENTS = 3;

/** Height of a capital letter, as a share of the font size. */
export const CAP_HEIGHT = data.capHeight / data.resolution;

/** Where a line of text sits around its origin, across. */
export type TextAlign = "left" | "centre" | "right";

/** How far the pen moves for `character` at font size 1. Unknown characters are drawn as "?". */
export function advance(character: string): number {
  const glyph = data.glyphs[character] ?? data.glyphs["?"];
  return (glyph?.ha ?? 0) / data.resolution;
}

/** How wide `text` is at font size 1. */
export function textWidth(text: string): number {
  let width = 0;
  for (const character of text) width += advance(character);
  return width;
}

/** How far the line starts left of its origin, for `align`. */
export function alignOffset(width: number, align: TextAlign): number {
  return align === "left" ? 0 : align === "right" ? width : width / 2;
}

/**
 * `text` as flat triangles facing +z, in a plane at z = 0: one line, at font size `size`, with the
 * baseline on y = 0 and the line placed around x = 0 by `align`.
 */
export function textGeometry(text: string, size: number, align: TextAlign = "centre"): THREE.BufferGeometry {
  const geometry = new THREE.ShapeGeometry(font.generateShapes(text, size), CURVE_SEGMENTS);
  geometry.translate(-alignOffset(textWidth(text) * size, align), 0, 0);
  return geometry;
}

/** A halo sits this far behind its text, so the two don't flicker where they overlap. */
export const HALO_DEPTH = 0.0005;

/** How many copies of the text, around it, make up its halo. */
const HALO_STEPS = 12;

/**
 * A rim around `text` (as from `textGeometry` with the same arguments), `width` wide at font size 1:
 * copies of the text moved that far every way. Drawn behind the text in the colour of what's behind
 * it, it keeps the letters apart from the track and from other text they overlap.
 */
export function haloGeometry(text: string, size: number, align: TextAlign = "centre", width = 0.07) {
  const text0 = textGeometry(text, size, align);
  const copies = Array.from({ length: HALO_STEPS }, (_, i) => {
    const angle = (2 * Math.PI * i) / HALO_STEPS;
    return text0.clone().translate(Math.cos(angle) * width * size, Math.sin(angle) * width * size, 0);
  });
  const halo = mergeGeometries(copies) ?? text0;
  copies.forEach((copy) => copy !== halo && copy.dispose());
  if (halo !== text0) text0.dispose();
  return halo;
}

/** A flat geometry as a Wavefront OBJ file, facing +z. Indices in the format count from 1. */
export function geometryToObj(geometry: THREE.BufferGeometry): string {
  const position = geometry.getAttribute("position");
  const lines = ["vn 0 0 1"];
  for (let i = 0; i < position.count; i++) {
    lines.push(`v ${position.getX(i).toFixed(5)} ${position.getY(i).toFixed(5)} 0`);
  }
  const index = geometry.getIndex();
  const indices = index ? Array.from(index.array) : Array.from({ length: position.count }, (_, i) => i);
  for (let i = 0; i + 2 < indices.length; i += 3) {
    lines.push(`f ${indices[i]! + 1}//1 ${indices[i + 1]! + 1}//1 ${indices[i + 2]! + 1}//1`);
  }
  return `${lines.join("\n")}\n`;
}
