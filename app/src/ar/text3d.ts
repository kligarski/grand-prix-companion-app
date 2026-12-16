import * as THREE from "three";
import { Font, type FontData } from "three/examples/jsm/loaders/FontLoader.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

import glyphData from "./glyphs.json";

// Text in the 3D views, as flat geometry in the app's display font. Neither three.js on expo-gl nor
// ViroReact can draw text in a font the app brings along (Viro's text only finds system fonts), so
// both build it from the font's outlines in glyphs.json (see scripts/build-glyphs.mjs).

const data = glyphData as unknown as FontData;
const font = new Font(data);

/** How many segments each curve of a letter gets. Labels are small, so a few are enough. */
const CURVE_SEGMENTS = 3;

/** How wide `text` is at font size 1. Unknown characters are drawn as "?". */
export function textWidth(text: string): number {
  let width = 0;
  for (const character of text) width += (data.glyphs[character] ?? data.glyphs["?"]!).ha;
  return width / data.resolution;
}

/**
 * `text` as flat triangles facing +z, in a plane at z = 0: one line, at font size `size`, with the
 * baseline on y = 0, centred on x = 0.
 */
export function textGeometry(text: string, size: number): THREE.BufferGeometry {
  return new THREE.ShapeGeometry(font.generateShapes(text, size), CURVE_SEGMENTS).translate(
    (-textWidth(text) * size) / 2,
    0,
    0,
  );
}

/** A halo sits this far behind its text, so the two don't flicker where they overlap. */
export const HALO_DEPTH = 0.0005;

/** How wide the halo is around the letters, at font size 1. */
const HALO_WIDTH = 0.07;

/** How many copies of the text, around it, make up its halo. */
const HALO_STEPS = 12;

/**
 * A rim around `text` (as from `textGeometry` with the same arguments): copies of the text moved
 * HALO_WIDTH every way. Drawn behind the text in the colour of what's behind it, it keeps the
 * letters apart from the track and from other text they overlap.
 */
export function haloGeometry(text: string, size: number): THREE.BufferGeometry {
  const letters = textGeometry(text, size);
  const copies = Array.from({ length: HALO_STEPS }, (_, i) => {
    const angle = (2 * Math.PI * i) / HALO_STEPS;
    return letters.clone().translate(Math.cos(angle) * HALO_WIDTH * size, Math.sin(angle) * HALO_WIDTH * size, 0);
  });
  // Copies of one geometry always merge.
  const halo = mergeGeometries(copies)!;
  [letters, ...copies].forEach((geometry) => geometry.dispose());
  return halo;
}

/** A flat, indexed geometry as a Wavefront OBJ file, facing +z. Indices in the format count from 1. */
export function geometryToObj(geometry: THREE.BufferGeometry): string {
  const position = geometry.getAttribute("position");
  const lines = ["vn 0 0 1"];
  for (let i = 0; i < position.count; i++) {
    lines.push(`v ${position.getX(i).toFixed(5)} ${position.getY(i).toFixed(5)} 0`);
  }
  const indices = geometry.getIndex()!.array;
  for (let i = 0; i + 2 < indices.length; i += 3) {
    lines.push(`f ${indices[i]! + 1}//1 ${indices[i + 1]! + 1}//1 ${indices[i + 2]! + 1}//1`);
  }
  return `${lines.join("\n")}\n`;
}
