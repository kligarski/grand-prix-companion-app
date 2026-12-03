import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { circuitFingerprint, circuitId, trackLengthKm } from "./circuits.ts";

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

describe("circuitFingerprint", () => {
  const circuit = {
    rotation: 91,
    outline: [
      [0, 0],
      [100, 0],
      [100, 100],
    ],
    heights: [10, 20, 30],
  };

  it("is the same for the same circuit and differs when its shape does", () => {
    const fingerprint = circuitFingerprint(circuit);
    assert.match(fingerprint, /^[0-9a-f]{8}$/);
    assert.equal(circuitFingerprint(structuredClone(circuit)), fingerprint);
    assert.notEqual(circuitFingerprint({ ...circuit, rotation: 92 }), fingerprint);
    assert.notEqual(circuitFingerprint({ ...circuit, heights: [10, 20, 31] }), fingerprint);
    assert.notEqual(
      circuitFingerprint({ ...circuit, outline: [...circuit.outline.slice(0, 2), [100, 101]] }),
      fingerprint,
    );
    assert.notEqual(circuitFingerprint({ ...circuit, heights: undefined }), fingerprint);
  });
});
