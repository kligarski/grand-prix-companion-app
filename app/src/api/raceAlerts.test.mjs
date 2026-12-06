import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { raceAlerts } from "./raceAlerts.ts";
import { race, session, withDriver } from "./testRace.mjs";

// A made-up race (see testRace.mjs) on lap 5 of 20 under the safety car, following DUN in P4.
const DUN = "40";
const BODY = "Test Grand Prix · Lap 5/20";

function live(state, snapshot = 1) {
  return { snapshot, state };
}

function alerts(before, after, favourite = "DUN") {
  return raceAlerts(live(before), live(after), session, favourite);
}

/** DUN crosses the line in `position`, ending another lap. */
function crossLine(state, position) {
  const driver = state.drivers[DUN];
  const laps = driver.laps + 1;
  return withDriver(state, DUN, {
    position,
    laps,
    lapHistory: { ...driver.lapHistory, [laps]: { ms: 91_000, position } },
  });
}

describe("raceAlerts", () => {
  it("alerts a track status change", () => {
    assert.deepEqual(alerts(race(), race()), []);
    assert.deepEqual(alerts(race(), race({ trackStatus: "green" })), [
      { kind: "flags", title: "Green flag", body: BODY },
    ]);
    assert.deepEqual(alerts(race({ trackStatus: "green" }), race()), [
      { kind: "flags", title: "Safety car", body: BODY },
    ]);
  });

  it("alerts the favourite's position at the line, not during a lap", () => {
    assert.deepEqual(alerts(race(), crossLine(race(), 3)), [
      { kind: "favourite", title: "Dunn up to P3", body: BODY },
    ]);
    assert.deepEqual(alerts(race(), crossLine(race(), 5)).map((alert) => alert.title), ["Dunn down to P5"]);
    assert.deepEqual(alerts(race(), crossLine(race(), 4)), []);
    assert.deepEqual(alerts(race(), withDriver(race(), DUN, { position: 3 })), []);
  });

  it("alerts the favourite pitting and retiring", () => {
    const pitting = withDriver(race(), DUN, { inPit: true });
    assert.deepEqual(alerts(race(), pitting), [{ kind: "favourite", title: "Dunn pits from P4", body: BODY }]);

    // Retiring wins over a pit entry in the same update, and is alerted once.
    const retired = withDriver(pitting, DUN, { retired: true });
    assert.deepEqual(alerts(race(), retired).map((alert) => alert.title), ["Dunn is out"]);
    assert.deepEqual(alerts(retired, retired), []);
  });

  it("only alerts flags without a favourite in the race", () => {
    const after = withDriver(race({ trackStatus: "green" }), DUN, { inPit: true });
    for (const favourite of [null, "XXX"]) {
      assert.deepEqual(alerts(race(), after, favourite).map((alert) => alert.kind), ["flags"]);
    }
  });

  it("ignores changes across a new snapshot and before the start", () => {
    const green = race({ trackStatus: "green" });
    assert.deepEqual(raceAlerts(live(race(), 1), live(green, 2), session, "DUN"), []);

    const inactive = race({ sessionStatus: "inactive" });
    assert.deepEqual(alerts(inactive, { ...inactive, trackStatus: "green" }), []);
  });

  it("alerts the result once at the finish", () => {
    const finish = race({ sessionStatus: "finished" });
    for (const [favourite, state, body] of [
      ["DUN", finish, "Abbott wins · Dunn P4"],
      ["DUN", withDriver(finish, DUN, { retired: true }), "Abbott wins · Dunn out"],
      [null, finish, "Abbott wins"],
    ]) {
      assert.deepEqual(alerts(race(), state, favourite), [{ kind: "result", title: "Chequered flag", body }]);
    }
    assert.deepEqual(alerts(finish, race({ sessionStatus: "finalised" })), []);
  });
});
