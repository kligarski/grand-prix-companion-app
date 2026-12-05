import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { circuitId, trackLengthKm } from "./circuits.ts";

describe("circuitId", () => {
  it("makes the server's id from a round's locality", () => {
    assert.equal(circuitId({ locality: "Spa" }), "spa");
    assert.equal(circuitId({ locality: "São Paulo" }), "sao-paulo");
    assert.equal(circuitId({ locality: "Monte Carlo" }), "monte-carlo");
  });
});

describe("trackLengthKm", () => {
  it("measures around the outline and back to the start, in km", () => {
    // A 3 km by 4 km rectangle in 1/10 m.
    const outline = [
      [0, 0],
      [30000, 0],
      [30000, 40000],
      [0, 40000],
    ];
    assert.equal(trackLengthKm(outline), 14);
  });
});
