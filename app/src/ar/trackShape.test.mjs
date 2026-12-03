import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { buildTrackShape, HEIGHT_EXAGGERATION, trackShapeToObj } from "./trackShape.ts";

// A 4000 × 2000 rectangle that climbs 100 along its far side.
const outline = [
  [0, 0],
  [2000, 0],
  [4000, 0],
  [4000, 2000],
  [2000, 2000],
  [0, 2000],
];
const heights = [500, 500, 500, 600, 600, 550];
const scale = 1 / 4000;

const close = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-9, `${actual} is not ${expected}`);
const closeTriple = (actual, expected) => expected.forEach((value, i) => close(actual[i], value));

describe("buildTrackShape", () => {
  it("makes the longer side 1 m and centres the track", () => {
    const { place } = buildTrackShape({ outline, heights, rotation: 0 });
    closeTriple(place([0, 0]), [-0.5, -0.25, 0]);
    closeTriple(place([4000, 2000]), [0.5, 0.25, 100 * scale * HEIGHT_EXAGGERATION]);
  });

  it("puts the lowest point on the table and exaggerates the climb", () => {
    const { vertices } = buildTrackShape({ outline, heights, rotation: 0 });
    const zs = vertices.map((v) => v[2]);
    close(Math.min(...zs), 0);
    close(Math.max(...zs), 100 * scale * HEIGHT_EXAGGERATION);
  });

  it("places every outline point on the track", () => {
    const { place } = buildTrackShape({ outline, heights, rotation: 0 });
    const lowest = Math.min(...heights);
    outline.forEach((point, i) => close(place(point)[2], (heights[i] - lowest) * scale * HEIGHT_EXAGGERATION));
  });

  it("gives a point beside the track the height of the nearest outline point", () => {
    const { place } = buildTrackShape({ outline, heights, rotation: 0 });
    closeTriple(place([3900, 1800]), [0.475, 0.2, 100 * scale * HEIGHT_EXAGGERATION]);
  });

  it("turns the outline anticlockwise by the circuit's rotation", () => {
    const { place } = buildTrackShape({ outline, heights, rotation: 90 });
    // The long side now runs along y; the first corner ends up at the right, bottom.
    closeTriple(place([0, 0]), [0.25, -0.5, 0]);
    closeTriple(place([4000, 0]), [0.25, 0.5, 0]);
  });

  it("is flat when the circuit has no heights", () => {
    const { vertices, place } = buildTrackShape({ outline, rotation: 0 });
    assert.ok(vertices.length > 0);
    assert.ok(vertices.every((v) => v[2] === 0));
    close(place([4000, 2000])[2], 0);
  });

  // Every triangle has its own vertices and is wound the way its normal points, never downwards.
  const assertFacesOutward = ({ vertices, normals, triangleIndices }) => {
    assert.equal(normals.length, vertices.length);
    assert.equal(triangleIndices.length, vertices.length / 3);
    assert.ok(normals.every((n) => n[2] > -1e-9));
    for (const normal of normals) close(Math.hypot(...normal), 1);
    for (const [a, b, c] of triangleIndices) {
      const [p, q, r] = [vertices[a], vertices[b], vertices[c]];
      const u = [q[0] - p[0], q[1] - p[1], q[2] - p[2]];
      const v = [r[0] - p[0], r[1] - p[1], r[2] - p[2]];
      const winding = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
      const facing = winding[0] * normals[a][0] + winding[1] * normals[a][1] + winding[2] * normals[a][2];
      assert.ok(facing >= -1e-15, "a triangle is wound against its normal");
    }
  };

  it("gives every triangle its own vertices, a unit normal and an outward winding", () => {
    const shape = buildTrackShape({ outline, heights, rotation: 0 });
    const { normals } = shape;
    assertFacesOutward(shape);
    // The top of the ribbon looks up.
    assert.ok(normals.some((n) => n[2] > 0.9));
  });

  it("leaves no triangle facing down on a hairpin tighter than the track is wide", () => {
    // The two legs are 4 apart; the ribbon is 2 cm wide on a model 1500 across, so 30 here.
    const hairpin = [
      [0, 0],
      [500, 0],
      [990, 0],
      [1000, 2],
      [990, 4],
      [500, 4],
      [0, 4],
      [-200, 150],
      [0, 400],
      [1200, 400],
      [1300, 0],
      [1200, -300],
      [0, -300],
      [-200, -150],
    ];
    assertFacesOutward(buildTrackShape({ outline: hairpin, heights: hairpin.map((_, i) => i * 10), rotation: 0 }));
  });
});

describe("trackShapeToObj", () => {
  it("writes vertices, normals and faces that count from 1", () => {
    const obj = trackShapeToObj({
      vertices: [
        [0, 0, 0],
        [1, 0, 0],
        [0, 0.5, 0],
      ],
      normals: [
        [0, 0, 1],
        [0, 0, 1],
        [0, 0, 1],
      ],
      triangleIndices: [[0, 1, 2]],
    });
    assert.equal(obj, "v 0 0 0\nv 1 0 0\nv 0 0.5 0\nvn 0 0 1\nvn 0 0 1\nvn 0 0 1\nf 1//1 2//2 3//3\n");
  });
});
