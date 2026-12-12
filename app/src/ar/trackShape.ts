import type { Circuit, Point } from "@/api/protocol";
// The extension is spelled out so that `node --test` can load this file without a bundler.
import { cross, dot, subtract, type Vector3 } from "../utils/vector3.ts";

export type TrackShape = {
  /** Corners of the triangles, in metres: x and y on the table, z up. Every triangle has its own three. */
  vertices: Vector3[];
  /** One per vertex. Triangles don't share vertices, so each is shaded flat. */
  normals: Vector3[];
  /** Three vertex indices per triangle, anticlockwise seen from outside the solid. */
  triangleIndices: Vector3[];
  /** Where a point in the circuit's coordinates is on the model: on the table, at the track's height there. */
  place: (point: Point) => Vector3;
};

/** The longer side of the model, in metres. */
export const MODEL_SIZE = 1;
/** Hills are this many times taller than true scale, where a circuit looks flat. */
export const HEIGHT_EXAGGERATION = 3;
const TRACK_WIDTH = 0.02;

/** What the model is built from. A circuit without heights (an older server) comes out flat. */
export type TrackSource = Pick<Circuit, "outline" | "rotation"> & { heights?: number[] };

export function nearestIndex(points: readonly (Point | Vector3)[], x: number, y: number): number {
  let nearest = 0;
  let nearestDistance = Infinity;
  points.forEach((point, i) => {
    const distance = (point[0] - x) ** 2 + (point[1] - y) ** 2;
    if (distance < nearestDistance) {
      nearest = i;
      nearestDistance = distance;
    }
  });
  return nearest;
}

export function buildTrackShape(circuit: TrackSource): TrackShape {
  const { outline } = circuit;
  if (outline.length < 3) throw new Error("The circuit's outline is too short to draw");

  // The data is y-up, so a positive rotation turns it anticlockwise.
  const angle = (circuit.rotation * Math.PI) / 180;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const rotate = ([x, y]: Point): Point => [x * cos - y * sin, x * sin + y * cos];

  const rotated = outline.map(rotate);
  const xs = rotated.map((p) => p[0]);
  const ys = rotated.map((p) => p[1]);
  const [minX, maxX, minY, maxY] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const scale = MODEL_SIZE / Math.max(maxX - minX, maxY - minY);
  if (!Number.isFinite(scale)) throw new Error("The circuit's outline has no size");
  const centreX = (minX + maxX) / 2;
  const centreY = (minY + maxY) / 2;
  const onTable = (point: Point): Point => {
    const [x, y] = rotate(point);
    return [(x - centreX) * scale, (y - centreY) * scale];
  };

  const heights = circuit.heights?.length === outline.length ? circuit.heights : outline.map(() => 0);
  const lowest = Math.min(...heights);
  const centres = outline.map((point, i): Vector3 => {
    const [x, y] = onTable(point);
    return [x, y, (heights[i]! - lowest) * scale * HEIGHT_EXAGGERATION];
  });

  // The ribbon's two edges at each point, half a width to either side of the direction of travel.
  // The outline is a loop, so the neighbours of the first and last points wrap around.
  const count = centres.length;
  const left: Vector3[] = [];
  const right: Vector3[] = [];
  centres.forEach(([x, y, z], i) => {
    const before = centres[(i + count - 1) % count]!;
    const after = centres[(i + 1) % count]!;
    const length = Math.hypot(after[0] - before[0], after[1] - before[1]) || 1;
    const sideX = (-(after[1] - before[1]) / length) * (TRACK_WIDTH / 2);
    const sideY = ((after[0] - before[0]) / length) * (TRACK_WIDTH / 2);
    left.push([x + sideX, y + sideY, z]);
    right.push([x - sideX, y - sideY, z]);
  });

  const vertices: Vector3[] = [];
  const normals: Vector3[] = [];
  const triangleIndices: Vector3[] = [];
  /**
   * Adds a triangle wound so that it faces `outward`. Each is turned on its own: on the inside of a
   * corner tighter than the ribbon is wide the edge runs backwards, and a face turned as a whole
   * would leave one half looking down, where it isn't drawn.
   */
  const addTriangle = (a: Vector3, b: Vector3, c: Vector3, outward: Vector3) => {
    const normal = cross(subtract(b, a), subtract(c, a));
    const length = Math.hypot(...normal);
    // No area: a wall where the track touches the table.
    if (length === 0) return;
    const sign = dot(normal, outward) >= 0 ? 1 : -1;
    const first = vertices.length;
    vertices.push(a, sign > 0 ? b : c, sign > 0 ? c : b);
    for (let i = 0; i < 3; i++) {
      normals.push([(sign * normal[0]) / length, (sign * normal[1]) / length, (sign * normal[2]) / length]);
    }
    triangleIndices.push([first, first + 1, first + 2]);
  };
  /** Adds the face a-b-c-d (corners in order around it) as two triangles. */
  const addFace = (a: Vector3, b: Vector3, c: Vector3, d: Vector3, outward: Vector3) => {
    addTriangle(a, b, c, outward);
    addTriangle(a, c, d, outward);
  };
  /** The point on the table straight below a point of the track: where a wall ends. */
  const onTableBelow = ([x, y]: Vector3): Vector3 => [x, y, 0];

  for (let i = 0; i < count; i++) {
    const next = (i + 1) % count;
    const [l0, l1, r0, r1] = [left[i]!, left[next]!, right[i]!, right[next]!];
    addFace(r0, r1, l1, l0, [0, 0, 1]);
    addFace(l0, l1, onTableBelow(l1), onTableBelow(l0), subtract(l0, r0));
    addFace(r0, r1, onTableBelow(r1), onTableBelow(r0), subtract(r0, l0));
  }

  const place = (point: Point): Vector3 => {
    const [x, y] = onTable(point);
    return [x, y, centres[nearestIndex(centres, x, y)]![2]];
  };

  return { vertices, normals, triangleIndices, place };
}

/**
 * The shape as a Wavefront OBJ file: the vertices, their normals, and one face per triangle.
 * Indices in the format count from 1.
 */
export function trackShapeToObj({ vertices, normals, triangleIndices }: TrackShape): string {
  const lines = [
    ...vertices.map((v) => `v ${v.join(" ")}`),
    ...normals.map((n) => `vn ${n.join(" ")}`),
    ...triangleIndices.map((triangle) => `f ${triangle.map((i) => `${i + 1}//${i + 1}`).join(" ")}`),
  ];
  return `${lines.join("\n")}\n`;
}
