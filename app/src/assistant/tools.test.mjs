import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { questionMessage } from "./prompt.ts";
import { createRaceTools, describeToolCall } from "./tools.ts";
import { raceState, session } from "./testRace.mjs";

const tools = createRaceTools(() => ({ session, state: raceState }));
const run = (name, args) => tools.find((tool) => tool.name === name).execute(args);

describe("rank_drivers", () => {
  it("takes the ranking however it's spelled, and a limit", () => {
    assert.match(run("rank_drivers", { by: "Oldest tyres" }), /^Tyre age, oldest first/);
    assert.match(run("rank_drivers", { by: "fastest-lap", limit: "1" }), /^Best lap.*\n1\. OKO .*\n\(3 more drivers not shown\)$/);
  });

  it("lists the rankings when it doesn't know the one asked for", () => {
    assert.match(run("rank_drivers", { by: "speed" }), /^Say what to rank by, one of: position, closest_gap, /);
    assert.match(run("rank_drivers", {}), /^Say what to rank by/);
  });
});

describe("get_driver", () => {
  it("finds the driver by code, number or name", () => {
    assert.match(run("get_driver", { driver: "kovac" }), /^KOV Luka Kovač/);
    // A number given as a number, and under another name.
    assert.match(run("get_driver", { driver: 7 }), /^OKO Oskar Okonkwo/);
    assert.match(run("get_driver", { code: "SAT" }), /^SAT Kenji Sato/);
  });

  it("explains what went wrong instead of throwing", () => {
    assert.equal(run("get_driver", { driver: "xyz" }), 'No driver matches "xyz". Drivers: OKO, KOV, VRN, LIN, SAT, OKJ');
    assert.equal(
      run("get_driver", { driver: "Okon" }),
      '"Okon" could be OKO (Oskar Okonkwo) or OKJ (Mira Okonjo). Ask with the code.',
    );
    assert.match(run("get_driver", {}), /^Say which driver/);
    assert.match(run("get_driver", undefined), /^Say which driver/);
  });
});

describe("compare_drivers", () => {
  it("compares the two drivers named", () => {
    assert.match(run("compare_drivers", { driver: "KOV", other: "Okonkwo" }), /^KOV and OKO\n/);
    assert.match(run("compare_drivers", { driver: "KOV" }), /^Say which driver/);
  });
});

describe("get_laps", () => {
  it("takes laps as numbers or text, or a single lap", () => {
    assert.match(run("get_laps", { driver: "OKO", from_lap: "2", to_lap: "lap 3" }), /^OKO Okonkwo, laps 2-3 /);
    assert.match(run("get_laps", { driver: "OKO", lap: 4 }), /^OKO Okonkwo, laps 4-4 /);
    assert.match(run("get_laps", { driver: "OKO", fromLap: 5 }), /^OKO Okonkwo, laps 5-6 /);
  });
});

describe("get_events", () => {
  it("covers the whole race without laps, and only the laps given", () => {
    assert.match(run("get_events", {}), /^What happened in the whole race so far/);
    assert.match(run("get_events", { from_lap: 2, to_lap: 2 }), /^What happened in lap 2 /);
  });

  it("covers everyone when the driver is all or nobody it knows", () => {
    assert.match(run("get_events", { driver: "all" }), /^What happened in the whole race so far/);
    assert.match(
      run("get_events", { driver: "VSC" }),
      /^No driver matches "VSC", so these are everyone's events\.\nWhat happened in the whole race so far/,
    );
    assert.match(run("get_events", { driver: "OKO" }), /^What happened to OKO in the whole race so far/);
    assert.match(
      run("get_events", { driver: "Okon" }),
      /^"Okon" could be OKO \(Oskar Okonkwo\) or OKJ \(Mira Okonjo\), so these are everyone's events\.\n/,
    );
  });
});

describe("describeToolCall", () => {
  const describeCall = (name, args) => describeToolCall(name, args, session.drivers);

  it("names what was looked up, with drivers by code", () => {
    assert.equal(describeCall("rank_drivers", { by: "oldest_tyres" }), "oldest tyres");
    assert.equal(describeCall("rank_drivers", {}), "drivers");
    assert.equal(describeCall("get_driver", { driver: "kovac" }), "KOV");
    assert.equal(describeCall("get_driver", { driver: "xyz" }), "xyz");
    assert.equal(describeCall("get_driver", {}), "a driver");
    assert.equal(describeCall("compare_drivers", { driver: 7, other: "Kovač" }), "OKO vs KOV");
  });

  it("gives the laps", () => {
    assert.equal(describeCall("get_laps", { driver: "OKO", from_lap: 20, to_lap: "30" }), "OKO laps 20–30");
    assert.equal(describeCall("get_laps", { driver: "OKO" }), "OKO laps");
    assert.equal(describeCall("get_events", { lap: 4 }), "events lap 4");
    assert.equal(describeCall("get_events", { from_lap: 5 }), "events from lap 5");
    assert.equal(describeCall("get_events", { to_lap: 5, driver: "all" }), "events up to lap 5");
    assert.equal(describeCall("get_events", { driver: "OKO" }), "events OKO");
    assert.equal(describeCall("get_events", undefined), "events");
  });

  it("names an unknown tool as it was called", () => {
    assert.equal(describeCall("get_weather", {}), "get_weather");
  });
});

describe("without a race", () => {
  it("says there's no race data", () => {
    for (const tool of createRaceTools(() => null)) assert.match(tool.execute({ driver: "OKO" }), /^No race data/);
  });
});

describe("questionMessage", () => {
  it("gives where the race is, then the question", () => {
    assert.equal(questionMessage("lap 6 of 10", " Who leads? "), "Now: lap 6 of 10\n\nQuestion: Who leads?");
  });
});
