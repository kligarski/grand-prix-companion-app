import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { toTrackSectors } from "./trackSectors.ts";

const outline = Array.from({ length: 24 }, (_, index) => [index * 100, 0]);
const at = (number, index) => ({ number, x: index * 100 + 10, y: 5, angle: 0 });

const circuit = {
  outline,
  corners: [at(1, 2), at(2, 5), at(3, 6), at(4, 14), at(5, 22)],
  marshalSectors: [at(1, 1), at(2, 4), at(3, 8), at(4, 12), at(5, 16), at(6, 21)],
  sectorEnds: [
    [800, 0],
    [1600, 0],
    [0, 0],
  ],
};

const placeOf = (...sectors) => toTrackSectors(circuit).placeOf(sectors);

describe("toTrackSectors", () => {
  it("names the turns inside a marshal sector and its timing sector", () => {
    assert.deepEqual(placeOf(1), { turns: "Turn 1", sectors: "Sector 1" });
    assert.deepEqual(placeOf(2), { turns: "Turns 2–3", sectors: "Sector 1" });
    assert.deepEqual(placeOf(4), { turns: "Turn 4", sectors: "Sector 2" });
  });

  it("names the turn before a marshal sector on a straight", () => {
    assert.deepEqual(placeOf(3), { turns: "after Turn 3", sectors: "Sector 2" });
    assert.deepEqual(placeOf(5), { turns: "after Turn 4", sectors: "Sector 3" });
  });

  it("joins several marshal sectors into one range, whatever order they come in", () => {
    assert.deepEqual(placeOf(4, 2, 3), { turns: "Turns 2–4", sectors: "Sectors 1–2" });
    assert.deepEqual(placeOf(3, 4), { turns: "Turn 4", sectors: "Sector 2" });
  });

  it("goes on over the finish line", () => {
    assert.deepEqual(placeOf(1, 6), { turns: "Turns 5–1", sectors: "Sectors 3–1" });
  });

  it("finds the turn before the first marshal sector of the lap", () => {
    const late = { ...circuit, corners: [at(1, 5), at(2, 22)] };
    assert.equal(toTrackSectors(late).placeOf([1]).turns, "after Turn 2");
  });

  it("gives no place for a marshal sector the circuit doesn't have", () => {
    assert.equal(placeOf(9), null);
  });

  it("is null for a circuit without marshal sectors or turns", () => {
    assert.equal(toTrackSectors({ ...circuit, marshalSectors: [] }), null);
    assert.equal(toTrackSectors({ ...circuit, corners: [] }), null);
  });
});
