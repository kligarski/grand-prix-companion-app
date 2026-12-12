import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { toRaceSummary } from "./raceSummary.ts";
import { race, session, withDriver } from "./testRace.mjs";

// A made-up race (see testRace.mjs): ABE, BRO, CAR, DUN, EVA and FOX on lap 5 of 20 under the safety car.
const FOX = "60";

function summarise(state, favourite = null) {
  return toRaceSummary(session, { state, previousBestSectorsMs: {} }, favourite);
}

function codes(summary) {
  return summary.rows.map((row) => row.code);
}

describe("toRaceSummary", () => {
  it("follows the leader without a favourite", () => {
    assert.deepEqual(summarise(race()), {
      meeting: "Test Grand Prix",
      lap: 5,
      totalLaps: 20,
      flag: "sc",
      flagLabel: "SC",
      flagShort: "SC",
      driver: { code: "ABE", position: "P1" },
      rows: [
        { position: 1, code: "ABE", teamColor: "#AA0000", interval: "LEADER", tyre: "MEDIUM" },
        { position: 2, code: "BRO", teamColor: "#00AA00", interval: "+1.200", tyre: "MEDIUM" },
        { position: 3, code: "CAR", teamColor: "#0000AA", interval: "+0.800", tyre: "HARD" },
      ],
    });
    assert.deepEqual(summarise(race(), "XXX"), summarise(race()));
  });

  it("shows the favourite between the cars ahead and behind", () => {
    const summary = summarise(race(), "DUN");
    assert.deepEqual(summary.driver, { code: "DUN", position: "P4" });
    assert.deepEqual(codes(summary), ["CAR", "DUN", "EVA"]);
  });

  it("keeps three rows at the front and back", () => {
    assert.deepEqual(codes(summarise(race(), "ABE")), ["ABE", "BRO", "CAR"]);

    const last = summarise(race(), "FOX");
    assert.deepEqual(codes(last), ["DUN", "EVA", "FOX"]);
    assert.deepEqual(
      last.rows.map((row) => [row.interval, row.tyre]),
      [
        ["+2.500", "SOFT"],
        ["+0.400", "HARD"],
        ["+1L", null],
      ],
    );

    // Stopped cars don't count: EVA is the last one running.
    assert.deepEqual(codes(summarise(withDriver(race(), FOX, { stopped: true }), "EVA")), ["CAR", "DUN", "EVA"]);
  });

  it("shows the favourite as out and the top three once they stop", () => {
    for (const changes of [{ retired: true }, { stopped: true }]) {
      const summary = summarise(withDriver(race(), FOX, changes), "FOX");
      assert.deepEqual(summary.driver, { code: "FOX", position: "DNF" });
      assert.deepEqual(codes(summary), ["ABE", "BRO", "CAR"]);
    }
  });

  it("labels the flag, and shows the chequered flag once the race is over", () => {
    for (const [changes, flag, flagLabel, flagShort] of [
      [{ trackStatus: "green" }, "green", null, null],
      [{ trackStatus: "vscEnding" }, "vscEnding", "VSC ending", "VSC"],
      [{ trackStatus: "red" }, "red", "Red flag", "RED"],
      [{ sessionStatus: "finished" }, "chequered", "Chequered flag", "FIN"],
      [{ sessionStatus: "finalised", trackStatus: "green" }, "chequered", "Chequered flag", "FIN"],
    ]) {
      const summary = summarise(race(changes));
      assert.deepEqual([summary.flag, summary.flagLabel, summary.flagShort], [flag, flagLabel, flagShort]);
    }
  });

  it("is null before anyone has a position", () => {
    assert.equal(summarise(race({ drivers: {} })), null);
  });
});
