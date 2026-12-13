import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  compareDrivers,
  driverDetails,
  findDriver,
  findDrivers,
  headerLine,
  lapTable,
  raceEvents,
  rankDrivers,
} from "./raceFacts.ts";
import { raceState, session } from "./testRace.mjs";

const find = (query) => findDriver(session.drivers, query)?.code ?? null;
const driver = (code) => findDriver(session.drivers, code);
const withDriver = (number, overrides) => ({
  ...raceState,
  drivers: { ...raceState.drivers, [number]: { ...raceState.drivers[number], ...overrides } },
});

describe("findDriver", () => {
  it("finds a driver by code, number, first, last or full name, whatever the case", () => {
    assert.equal(find("kov"), "KOV");
    assert.equal(find("23"), "KOV");
    assert.equal(find("#7"), "OKO");
    assert.equal(find("Luka"), "KOV");
    assert.equal(find("VAREN"), "VRN");
    assert.equal(find("  nora   lindqvist "), "LIN");
    assert.equal(find("Okonkwo Oskar"), "OKO");
  });

  it("ignores diacritics", () => {
    assert.equal(find("Kovac"), "KOV");
    assert.equal(find("Kovač"), "KOV");
  });

  it("takes a unique prefix of three or more letters of the last name", () => {
    assert.equal(find("Lindq"), "LIN");
    assert.equal(find("okonk"), "OKO");
    assert.equal(find("Li"), null);
  });

  it("finds a code or number inside a longer query", () => {
    assert.equal(find("OKO Oskar Okonkwo"), "OKO");
    assert.equal(find("Okonkwo (OKO)"), "OKO");
    assert.equal(find("car 7"), "OKO");
    assert.equal(find("No. 23"), "KOV");
    // Two drivers.
    assert.equal(find("OKO and KOV"), null);
  });

  it("prefers an exact code to a name prefix", () => {
    // OKO is a code and the start of two last names.
    assert.equal(find("oko"), "OKO");
  });

  it("gives null for nothing or nobody, and the candidates from findDrivers", () => {
    assert.equal(find(""), null);
    assert.equal(find("xyz"), null);
    assert.equal(find("99"), null);
    assert.equal(find("Okon"), null);
    assert.deepEqual(
      findDrivers(session.drivers, "Okon").map((driver) => driver.code),
      ["OKO", "OKJ"],
    );
  });
});

describe("headerLine", () => {
  const header = (overrides) => headerLine(session, { ...raceState, ...overrides });

  it("gives the race, the lap, the laps to go, the leader, the track, the weather and the safety cars so far", () => {
    assert.equal(
      headerLine(session, raceState),
      "Fictional Grand Prix, Race | lap 7 of 10 | 4 laps to go | leader: OKO Okonkwo, leading by 1.104s over KOV Kovač (P2) | " +
        "fastest lap: OKO Okonkwo 1:31.870 on lap 5 | " +
        "track: green flag | dry | track 32°C | air 19°C | " +
        "safety cars and red flags so far: safety car laps 2-4 (that lap: SAT retired after 1 lap, CAR 30 (SAT) STOPPED AT TURN 9)",
    );
    assert.equal(
      header({ trackStatus: "sc", sessionStatus: "finished", weather: { rainfall: true }, raceControl: {}, drivers: {} }),
      "Fictional Grand Prix, Race | lap 7 of 10 | track: safety car | race finished | raining | safety cars and red flags so far: none",
    );
  });

  it("counts laps to go from the leader's completed laps", () => {
    const leaderOn = (laps) => withDriver(7, { laps });
    assert.match(headerLine(session, { ...leaderOn(9), lap: 10 }), /\| lap 10 of 10 \| final lap \|/);
    // Over the line, but the session isn't finished yet.
    assert.doesNotMatch(headerLine(session, { ...leaderOn(10), lap: 10 }), /to go|final lap/);
    // Without a leader, from the lap counter.
    assert.match(header({ lap: 1, drivers: {} }), /\| 10 laps to go \|/);
  });

  it("says when a safety car is still out", () => {
    const raceControl = {
      0: { t: 0, utc: "", lap: 6, category: "SafetyCar", message: "VSC DEPLOYED" },
    };
    assert.match(header({ raceControl }), /so far: virtual safety car from lap 6, still on$/);
  });

  it("ends a safety car when the next one or a red flag comes, and a red flag at the restart", () => {
    const raceControl = {
      0: { t: 0, utc: "", lap: 3, category: "SafetyCar", message: "VSC DEPLOYED" },
      1: { t: 0, utc: "", lap: 4, category: "SafetyCar", message: "SAFETY CAR DEPLOYED" },
      2: { t: 0, utc: "", lap: 5, category: "Other", message: "RED FLAG - RACE SUSPENDED" },
      3: { t: 0, utc: "", lap: 6, category: "Other", message: "STANDING START" },
    };
    assert.match(
      header({ raceControl }),
      /so far: virtual safety car laps 3-4; safety car laps 4-5; red flag laps 5-6$/,
    );
  });

  it("says one that was still on at the end went to the finish", () => {
    const raceControl = { 0: { t: 0, utc: "", lap: 9, category: "Other", message: "RED FLAG - RACE SUSPENDED" } };
    assert.match(header({ raceControl, sessionStatus: "finished" }), /so far: red flag from lap 9, to the finish$/);
  });
});

describe("rankDrivers", () => {
  const rank = (by, limit) => rankDrivers(session, raceState, by, limit).split("\n");

  it("puts the answer first, with the value it's ranked by", () => {
    assert.deepEqual(rank("oldest_tyres", 2), [
      "Tyre age, oldest first:",
      "1. LIN Lindqvist (P4): MEDIUM tyres that have done 9 laps, no stops",
      "2. KOV Kovač (P2): SOFT tyres that have done 6 laps, no stops",
      "(2 more drivers not shown)",
    ]);
    assert.deepEqual(rank("fastest_lap", 1), [
      "Best lap of each driver, fastest first:",
      "1. OKO Okonkwo (P1): 1:31.870 on lap 5",
      "(3 more drivers not shown)",
    ]);
  });

  it("gives the running order with cars out of the race marked", () => {
    const lines = rank("position", 6);
    assert.equal(lines[1], "1. OKO Okonkwo (P1): leading by 1.104s over KOV Kovač (P2) | HARD tyres that have done 3 laps | 1 stop (lap 3)");
    assert.equal(
      lines[2],
      "2. KOV Kovač (P2): 1.104s behind the leader, 1.104s behind the car ahead | SOFT tyres that have done 6 laps | no stops",
    );
    assert.equal(lines[5], "5. SAT Sato (P5): OUT, retired after 1 lap | no stops");
    assert.equal(lines[6], "6. OKJ Okonjo (P?): no stops");
  });

  it("leaves out cars out of the race and cars without the value", () => {
    assert.deepEqual(rank("closest_gap").slice(1), [
      "1. KOV Kovač (P2): 1.104s behind OKO Okonkwo (P1)",
      "2. VRN Varen (P3): 1:03.109 behind KOV Kovač (P2)",
    ]);
    assert.deepEqual(rank("places_lost").slice(1), ["1. KOV Kovač (P2): down 1 place, started P1"]);
  });

  it("marks ties, and says first who shares first place", () => {
    const lines = rank("most_pit_stops");
    assert.equal(lines[1], "Tied for first: OKO Okonkwo and VRN Varen");
    assert.equal(lines[2], "1. OKO Okonkwo (P1): 1 stop (lap 3) (tied)");
    // No line about ties when the first is alone.
    assert.doesNotMatch(rankDrivers(session, raceState, "oldest_tyres"), /Tied for first/);
  });

  it("says when nobody has the value", () => {
    const noTyres = { ...raceState, drivers: { 7: { ...raceState.drivers[7], tyre: null } } };
    assert.equal(rankDrivers(session, noTyres, "oldest_tyres"), "No tyre data yet.");
  });
});

describe("driverDetails", () => {
  it("gives the position, start, gaps, tyres, stops, lap times and race control", () => {
    assert.deepEqual(driverDetails(session, raceState, driver("KOV")).split("\n"), [
      "KOV Luka Kovač (#23, Fjord GP)",
      "Position now: P2",
      "Start: P1 on the grid, 1 place lost since",
      "Gap to the leader: 1.104s",
      "Car ahead: OKO Okonkwo (P1), 1.104s in front",
      "Car behind: VRN Varen (P3), 1:03.109 back",
      "Tyres: SOFT tyres that have done 6 laps (new when fitted)",
      "Stints: SOFT new laps 1-6 (current)",
      "Pit stops: none",
      "Lap times: last 1:32.550, best 1:32.010 on lap 5",
      "Fastest lap of the race: OKO Okonkwo 1:31.870",
      "Race control about KOV, latest first:",
      "Lap 2: FIA STEWARDS: TURN 1 INCIDENT INVOLVING CARS 7 (OKO) AND 23 (KOV) UNDER INVESTIGATION - CAUSING A COLLISION",
      "Lap 1: TURN 1 INCIDENT INVOLVING CARS 7 (OKO) AND 23 (KOV) NOTED - CAUSING A COLLISION",
      "Lap 1: CAR 23 (KOV) TIME 1:45.123 DELETED - TRACK LIMITS AT TURN 4 LAP 1",
    ]);
  });

  it("gives the leader's lead, and says when the driver set the fastest lap or is out", () => {
    const oko = driverDetails(session, raceState, driver("OKO"));
    assert.match(oko, /\nLeading by 1\.104s over KOV Kovač \(P2\)\n/);
    assert.match(oko, /\nOKO has the fastest lap of the race\n/);
    assert.match(
      driverDetails(session, raceState, driver("SAT")),
      /\nOut of the race: retired after 1 lap\. Start: P3 on the grid\n/,
    );
  });

  it("works out where stints ended, from the tyre age and the pit stops", () => {
    assert.match(driverDetails(session, raceState, driver("OKO")), /\nStints: MEDIUM new laps 1-3, HARD new laps 4-6 \(current\)\n/);
    // A stop without a lap: the stint ends where the tyre age says.
    assert.match(
      driverDetails(session, raceState, driver("VRN")),
      /\nStints: MEDIUM used \(2 laps old\) laps 1-4, HARD new laps 5-6 \(current\)\n/,
    );
  });
});

describe("compareDrivers", () => {
  it("gives the gap and who is quicker, leaving out pit laps, then the latest lap", () => {
    assert.deepEqual(compareDrivers(session, raceState, driver("KOV"), driver("OKO")).split("\n"), [
      "KOV and OKO",
      "KOV Kovač: P2 | SOFT tyres that have done 6 laps | no stops | last 1:32.550, best 1:32.010",
      "OKO Okonkwo: P1 | HARD tyres that have done 3 laps | 1 stop (lap 3) | last 1:32.301, best 1:31.870",
      "Gap now: KOV is 1.104s behind OKO",
      // OKO pitted on lap 3, so laps 3 and 4 are left out.
      "Pace over laps 1, 2, 5, 6 (pit laps left out): OKO was 0.094s a lap faster (average OKO 1:33.071, KOV 1:33.165), so OKO is pulling away from KOV",
      "Lap 6: OKO 1:32.301, KOV 1:32.550, OKO 0.249s faster",
      "OKO pitted on lap 3, so lap 6 shows the pace after it.",
    ]);
  });

  it("says the car behind is catching when it's quicker", () => {
    const quickKov = withDriver(23, {
      lapHistory: { 5: { ms: 91_000, position: 2 }, 6: { ms: 91_100, position: 2 } },
    });
    assert.match(compareDrivers(session, quickKov, driver("OKO"), driver("KOV")), /so KOV is catching OKO\nLap 6: OKO 1:32.301, KOV 1:31.100, KOV 1.201s faster$/);
  });

  it("takes the gap between cars next to each other from the interval, even when one is lapped", () => {
    const state = withDriver(4, { interval: { ms: 20_000, laps: 0 } });
    assert.match(compareDrivers(session, state, driver("VRN"), driver("LIN")), /Gap now: LIN is 20\.000s behind VRN/);
  });

  it("refuses the same driver twice and skips pace without shared laps", () => {
    assert.equal(compareDrivers(session, raceState, driver("OKO"), driver("OKO")), "Both are OKO; name two different drivers.");
    assert.doesNotMatch(compareDrivers(session, raceState, driver("OKO"), driver("VRN")), /Pace/);
  });
});

describe("lapTable", () => {
  it("gives a summary of the race, then the laps asked for, with pit laps marked", () => {
    assert.deepEqual(lapTable(session, raceState, driver("OKO"), 2, 3).split("\n"), [
      "OKO Okonkwo, laps 2-3 of 6 completed laps",
      "Stints: MEDIUM new laps 1-3, HARD new laps 4-6 (current)",
      "Position at the end of each lap: P2 lap 1, P1 lap 2, P3 lap 3, P2 lap 4, P1 laps 5-6",
      "Best lap: 1:31.870 on lap 5",
      "lap,position,time",
      "2,1,1:33.110",
      "3,3,1:54.500,pit stop",
    ]);
  });

  it("gives the last laps without a range, and keeps a range inside the race", () => {
    assert.match(lapTable(session, raceState, driver("OKO")), /^OKO Okonkwo, laps 1-6 of 6 completed laps\n/);
    assert.match(lapTable(session, raceState, driver("OKO"), 5, 40), /^OKO Okonkwo, laps 5-6 /);
    assert.match(lapTable(session, raceState, driver("OKO"), 4, 2), /^OKO Okonkwo, laps 2-4 /);
    assert.equal(lapTable(session, raceState, driver("OKO"), 9), "OKO has completed only 6 laps.");
    assert.equal(
      lapTable(session, raceState, driver("OKO"), undefined, 0),
      "There are no such laps; OKO has completed laps 1-6.",
    );
    assert.equal(lapTable(session, raceState, driver("LIN")), "LIN has no lap times yet.");
  });
});

describe("raceEvents", () => {
  it("gives position changes, stops, retirements, safety cars, incidents and other messages", () => {
    assert.deepEqual(raceEvents(session, raceState).split("\n"), [
      "What happened in the whole race so far (the race is on lap 7 of 10):",
      "Position changes since the start: OKO P2 to P1 (up 1), KOV P1 to P2 (down 1)",
      "Pit stops: lap 3 OKO",
      "Out of the race: SAT retired after 1 lap",
      "Safety cars and red flags: safety car laps 2-4 (that lap: SAT retired after 1 lap, CAR 30 (SAT) STOPPED AT TURN 9)",
      "Incidents and penalties, one per line:",
      "TURN 1 INCIDENT INVOLVING CARS 7 (OKO) AND 23 (KOV) - CAUSING A COLLISION: noted lap 1, under investigation lap 2",
      "5 SECOND TIME PENALTY FOR CAR 7 (OKO) - CAUSING A COLLISION: given lap 5, served lap 6",
      "Other race control messages:",
      "GREEN LIGHT - PIT EXIT OPEN",
      "Lap 2: CAR 30 (SAT) STOPPED AT TURN 9",
      "(3 blue flag, sector flag and deleted lap time messages left out)",
    ]);
  });

  it("covers only the laps asked for", () => {
    const lap2 = raceEvents(session, raceState, 2, 2);
    assert.match(lap2, /^What happened in lap 2 /);
    assert.match(lap2, /\nPosition changes since the end of lap 1: OKO P2 to P1 \(up 1\), KOV P1 to P2 \(down 1\)\n/);
    assert.match(lap2, /\nPit stops: none\n/);
    assert.match(lap2, /: under investigation lap 2\n/);
    assert.doesNotMatch(lap2, /PENALTY|PIT EXIT/);
    assert.match(raceEvents(session, raceState, 8, 9), /^Lap 8 hasn't been reached yet/);
  });

  it("puts a retirement in the lap the car stopped in", () => {
    assert.doesNotMatch(raceEvents(session, raceState, 1, 1), /Out of the race/);
    assert.match(raceEvents(session, raceState, 2, 2), /\nOut of the race: SAT retired after 1 lap\n/);
  });

  it("keeps a served penalty on the penalty's line when race control leaves the reason off", () => {
    const state = {
      ...raceState,
      raceControl: {
        0: { t: 0, utc: "", lap: 3, category: "Other", message: "FIA STEWARDS: 5 SECOND TIME PENALTY FOR CAR 7 (OKO) - TRACK LIMITS" },
        1: { t: 0, utc: "", lap: 6, category: "Other", message: "FIA STEWARDS: PENALTY SERVED - 5 SECOND TIME PENALTY FOR CAR 7 (OKO)" },
      },
    };
    assert.match(
      raceEvents(session, state),
      /\nIncidents and penalties, one per line:\n5 SECOND TIME PENALTY FOR CAR 7 \(OKO\) - TRACK LIMITS: given lap 3, served lap 6$/,
    );
  });

  it("keeps only one driver's events, with their deleted lap times", () => {
    const kov = raceEvents(session, raceState, undefined, undefined, driver("KOV"));
    assert.match(kov, /\nPosition changes since the start: KOV P1 to P2 \(down 1\)\n/);
    assert.match(kov, /\nPit stops: none\n/);
    assert.doesNotMatch(kov, /PENALTY/);
    assert.match(kov, /\nLap 1: CAR 23 \(KOV\) TIME 1:45.123 DELETED - TRACK LIMITS AT TURN 4 LAP 1$/);
  });
});
