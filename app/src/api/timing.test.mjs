import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { toTimingDetails, toTimingEntries } from "./timing.ts";

const driver = (sectorsMs, overrides = {}) => ({
  inPit: false,
  retired: false,
  stopped: false,
  sectors: sectorsMs.map((ms) => ({ ms, status: "none" })),
  bestSectorsMs: [null, null, null],
  lastLapMs: null,
  bestLapMs: null,
  pitStopCount: 0,
  ...overrides,
});

const statuses = (state, sessionFinished = false) =>
  toTimingDetails(state, [], sessionFinished).sectors.map((sector) => sector.status);
const labels = (state) => toTimingDetails(state).sectors.map((sector) => sector.label);

describe("toTimingDetails sectors", () => {
  it("marks the sector after the last timed one as in progress", () => {
    assert.deepEqual(statuses(driver([null, null, null])), ["inProgress", "none", "none"]);
    assert.deepEqual(statuses(driver([30_000, null, null])), ["noImprovement", "inProgress", "none"]);
    assert.deepEqual(statuses(driver([30_000, 40_000, null])), ["noImprovement", "noImprovement", "inProgress"]);
  });

  it("doesn't go back to a sector that was never timed, e.g. when joined mid-lap", () => {
    assert.deepEqual(statuses(driver([null, 40_000, null])), ["none", "noImprovement", "inProgress"]);
  });

  it("goes on to S1 after S3, keeping the rest of the last lap until S1's time clears it", () => {
    // The feed keeps all three times after the line, until the next lap's S1 time comes.
    const crossedTheLine = driver([30_000, 40_000, 20_000]);
    assert.deepEqual(statuses(crossedTheLine), ["inProgress", "noImprovement", "noImprovement"]);
    assert.deepEqual(labels(crossedTheLine), ["S1 —", "S2 40.000", "S3 20.000"]);
    // Joined mid-lap 1, which has no S1 time.
    assert.deepEqual(statuses(driver([null, null, 20_000])), ["inProgress", "none", "noImprovement"]);
  });

  it("has nothing in progress for a car in the pit, or one that finished after the chequered flag", () => {
    assert.deepEqual(statuses(driver([30_000, null, null], { inPit: true })), ["noImprovement", "none", "none"]);
    assert.deepEqual(statuses(driver([30_000, 40_000, 20_000]), true), [
      "noImprovement",
      "noImprovement",
      "noImprovement",
    ]);
    // Still on its last lap after the flag.
    assert.deepEqual(statuses(driver([30_000, null, null]), true), ["noImprovement", "inProgress", "none"]);
  });
});

describe("toTimingEntries", () => {
  const session = {
    drivers: [
      { number: "1", code: "NOR", lastName: "Norris", teamColour: "F47600" },
      { number: "81", code: "PIA", lastName: "Piastri", teamColour: "F47600" },
    ],
  };
  const inRace = (position) => driver([null, null, null], { position, interval: null, tyre: null, miniSectors: [] });
  const live = (drivers, sessionStatus = "started") => ({
    state: { sessionStatus, drivers },
    previousBestSectorsMs: {},
  });

  it("lists the drivers in running order", () => {
    const entries = toTimingEntries(session, live({ 1: inRace(2), 81: inRace(1) }));
    assert.deepEqual(
      entries.map(({ position, code }) => [position, code]),
      [
        [1, "PIA"],
        [2, "NOR"],
      ],
    );
  });

  it("keeps the entry of a driver until something in it changes", () => {
    const drivers = { 1: inRace(1), 81: inRace(2) };
    const [norris, piastri] = toTimingEntries(session, live(drivers));
    const updated = { ...drivers, 81: { ...drivers[81], interval: { ms: 1200, laps: 0 } } };
    const [sameNorris, newPiastri] = toTimingEntries(session, live(updated));
    assert.equal(sameNorris, norris);
    assert.notEqual(newPiastri, piastri);
    assert.equal(newPiastri.value, "+1.200");
    assert.notEqual(toTimingEntries(session, live(updated, "finished"))[0], norris);
  });
});
