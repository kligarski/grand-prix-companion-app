import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { filterRaceControl, toRaceControlEntries } from "./raceControl.ts";

const SECOND = 1000;

const flag = (name, sector, rest = {}) => ({
  category: "Flag",
  flag: name,
  scope: sector === undefined ? "Track" : "Sector",
  sector,
  message: sector === undefined ? name : `${name} IN TRACK SECTOR ${sector}`,
  ...rest,
});
const safetyCar = (message, mode) => ({ category: "SafetyCar", mode, message });
const other = (message) => ({ category: "Other", message });

const entriesOf = (messages, { raceStartT = 0, track } = {}) =>
  toRaceControlEntries(
    Object.fromEntries(messages.map((message, index) => [index, { t: index * SECOND, utc: "", lap: 1, ...message }])),
    raceStartT,
    track,
  );

const parse = (message) => {
  const [{ kind, title, note }] = entriesOf([message]);
  return [kind, title, note];
};

describe("toRaceControlEntries", () => {
  it("puts the newest message first", () => {
    const messages = Array.from({ length: 12 }, (_, index) => other(`MESSAGE ${index}`));
    assert.deepEqual(
      entriesOf(messages).map((entry) => entry.id),
      ["11", "10", "9", "8", "7", "6", "5", "4", "3", "2", "1", "0"],
    );
  });

  it("leaves out messages from before the race, and blue flags", () => {
    const messages = [
      other("PIT EXIT CLOSED"),
      other("RACE START"),
      { category: "Flag", flag: "BLUE", scope: "Driver", message: "WAVED BLUE FLAG FOR CAR 12 (KOV) TIMED AT 15:54:53" },
    ];
    assert.deepEqual(
      entriesOf(messages, { raceStartT: SECOND }).map((entry) => entry.title),
      ["Race start"],
    );
  });

  it("is empty without messages", () => {
    assert.deepEqual(entriesOf([]), []);
  });
});

describe("messages about the whole track", () => {
  it("reads the safety car", () => {
    assert.deepEqual(parse(safetyCar("SAFETY CAR DEPLOYED", "SAFETY CAR")), ["safetyCar", "Safety car deployed", undefined]);
    assert.deepEqual(parse(safetyCar("SAFETY CAR IN THIS LAP", "SAFETY CAR")), [
      "safetyCar",
      "Safety car in this lap",
      undefined,
    ]);
  });

  it("spells out the virtual safety car, under either name", () => {
    const deployed = ["virtualSafetyCar", "Virtual safety car deployed", undefined];
    assert.deepEqual(parse(safetyCar("VSC DEPLOYED", "VSC")), deployed);
    assert.deepEqual(parse(safetyCar("VIRTUAL SAFETY CAR DEPLOYED", "VIRTUAL SAFETY CAR")), deployed);
  });

  it("reads red, green and chequered flags", () => {
    assert.deepEqual(parse(other("RED FLAG - RACE SUSPENDED")), ["red", "Red flag", "Race suspended"]);
    assert.deepEqual(parse(flag("RED", undefined, { message: "RED FLAG" })), ["red", "Red flag", undefined]);
    assert.deepEqual(parse(flag("CLEAR", undefined, { message: "TRACK CLEAR" })), ["green", "Track clear", undefined]);
    assert.deepEqual(parse(flag("GREEN", undefined, { message: "GREEN LIGHT - PIT EXIT OPEN" })), [
      "green",
      "Green light",
      "Pit exit open",
    ]);
    assert.deepEqual(parse(flag("CHEQUERED", undefined, { message: "CHEQUERED FLAG" })), [
      "chequered",
      "Chequered flag",
      undefined,
    ]);
  });

  it("reads overtake mode", () => {
    assert.deepEqual(parse(other("OVERTAKE ENABLED")), ["overtake", "Overtake enabled", undefined]);
  });

  it("keeps the text of messages it doesn't know", () => {
    assert.deepEqual(parse(other("MARSHALS ON TRACK AT TURN 6")), ["other", "Marshals on track at Turn 6", undefined]);
    assert.deepEqual(parse(other("RESUMPTION ORDER: 3, 16, 12")), ["other", "Resumption order", "3, 16, 12"]);
    assert.deepEqual(parse(other("RACE WILL RESUME AT 15:45")), ["other", "Race will resume at 15:45", undefined]);
    assert.deepEqual(parse(other("FIA STEWARDS: REPRIMAND FOR CAR 12 (KOV) - IMPEDING")), [
      "other",
      "Reprimand for #12 KOV",
      "Impeding",
    ]);
  });
});

describe("messages about drivers", () => {
  it("reads each stage of an incident", () => {
    const incident = "TURN 6 INCIDENT INVOLVING CARS 27 (RUI) AND 4 (BEK)";
    const reason = " - CAUSING A COLLISION (15:04:29)";
    const note = "Turn 6 · Causing a collision";
    assert.deepEqual(parse(other(`${incident} NOTED${reason}`)), [
      "incident",
      "Incident: #27 RUI, #4 BEK",
      note,
    ]);
    assert.deepEqual(parse(other(`FIA STEWARDS: ${incident} UNDER INVESTIGATION${reason}`)), [
      "investigation",
      "#27 RUI, #4 BEK investigated",
      note,
    ]);
    assert.deepEqual(parse(other(`FIA STEWARDS: ${incident} WILL BE INVESTIGATED AFTER THE RACE${reason}`)), [
      "investigation",
      "#27 RUI, #4 BEK investigated",
      `After the race · ${note}`,
    ]);
    assert.deepEqual(parse(other(`FIA STEWARDS: ${incident} NO FURTHER ACTION${reason}`)), [
      "noAction",
      "#27 RUI, #4 BEK: no action",
      note,
    ]);
    assert.deepEqual(parse(other(`FIA STEWARDS: ${incident} REVIEWED NO FURTHER INVESTIGATION${reason}`)), [
      "noAction",
      "#27 RUI, #4 BEK: no action",
      note,
    ]);
  });

  it("reads incidents without a turn, a reason, or with more cars", () => {
    assert.deepEqual(parse(other("INCIDENT INVOLVING CAR 31 (NAS) NOTED - FALSE START - OUT OF POSITION (15:47:45)")), [
      "incident",
      "Incident: #31 NAS",
      "False start, out of position",
    ]);
    assert.deepEqual(parse(other("INCIDENT INVOLVING CARS 4 (BEK), 7 (MRE) AND 27 (RUI) NOTED (14:03:57)")), [
      "incident",
      "Incident: #4 BEK, #7 MRE, #27 RUI",
      undefined,
    ]);
  });

  it("reads penalties, and when they're served", () => {
    assert.deepEqual(
      parse(other("FIA STEWARDS: 5 SECOND TIME PENALTY FOR CAR 31 (NAS) - SPEEDING IN THE PIT LANE (15:04:43)")),
      ["penalty", "#31 NAS: 5 s time penalty", "Speeding in the pit lane"],
    );
    assert.deepEqual(parse(other("FIA STEWARDS: DRIVE THROUGH PENALTY FOR CAR 31 (NAS)")), [
      "penalty",
      "#31 NAS: drive through penalty",
      undefined,
    ]);
    assert.deepEqual(
      parse(other("FIA STEWARDS: PENALTY SERVED - 5 SECOND TIME PENALTY FOR CAR 31 (NAS) - SPEEDING (15:04:43)")),
      ["penalty", "#31 NAS: penalty served", "5 s time penalty"],
    );
  });

  it("reads deleted lap times, with the lap they were set on", () => {
    assert.deepEqual(
      parse(other("CAR 7 (MRE) TIME 1:53.978 DELETED - TRACK LIMITS AT TURN 4 LAP 5 15:14:32")),
      ["deleted", "#7 MRE: lap time deleted", "Track limits · Turn 4 · Lap 5"],
    );
    assert.deepEqual(parse(other("CAR 7 (MRE) TIME 1:53.978 DELETED")), ["deleted", "#7 MRE: lap time deleted", undefined]);
  });

  it("shortens the longest wordings, so they fit in one line", () => {
    assert.deepEqual(
      parse(other("TURN 8 INCIDENT INVOLVING CAR 4 (BEK) NOTED - LEAVING THE TRACK AND GAINING AN ADVANTAGE (15:04:29)")),
      ["incident", "Incident: #4 BEK", "Turn 8 · Gaining an advantage off track"],
    );
    assert.deepEqual(
      parse(other("FIA STEWARDS: 10 SECOND TIME PENALTY FOR CAR 4 (BEK) - FORCING ANOTHER DRIVER OFF THE TRACK (15:04:29)")),
      ["penalty", "#4 BEK: 10 s time penalty", "Forcing a driver off the track"],
    );
    assert.deepEqual(parse(other("RECOVERY VEHICLE ON TRACK AT TURN 6")), ["other", "Recovery vehicle at Turn 6", undefined]);
  });

  it("reads a flag shown to one driver", () => {
    const blackAndWhite = {
      category: "Flag",
      flag: "BLACK AND WHITE",
      scope: "Driver",
      message: "BLACK AND WHITE FLAG FOR CAR 7 (MRE) - TRACK LIMITS",
    };
    assert.deepEqual(parse(blackAndWhite), ["warning", "#7 MRE: black and white flag", "Track limits"]);
  });
});

describe("yellow flags", () => {
  const yellows = (messages, options) =>
    entriesOf(messages, options).map(({ id, title, note }) => [id, title, note]);

  it("joins neighbouring sectors and repeated messages into one entry", () => {
    const messages = [flag("YELLOW", 7), flag("DOUBLE YELLOW", 7), flag("YELLOW", 6)];
    assert.deepEqual(yellows(messages), [["0", "Double yellow", "Marshal sectors 6–7"]]);
  });

  it("joins two entries when a sector between them goes yellow", () => {
    const messages = [flag("YELLOW", 7), flag("DOUBLE YELLOW", 5), flag("YELLOW", 6)];
    assert.deepEqual(yellows(messages), [["0", "Double yellow", "Marshal sectors 5–7"]]);
  });

  it("keeps sectors apart from each other separate", () => {
    const messages = [flag("YELLOW", 2), flag("YELLOW", 9)];
    assert.deepEqual(yellows(messages), [
      ["1", "Yellow flag", "Marshal sector 9"],
      ["0", "Yellow flag", "Marshal sector 2"],
    ]);
  });

  it("says when every sector is clear, and on which lap", () => {
    const messages = [flag("YELLOW", 6), flag("YELLOW", 7), flag("CLEAR", 6)];
    assert.deepEqual(yellows(messages), [["0", "Yellow flag", "Marshal sectors 6–7"]]);
    assert.deepEqual(yellows([...messages, flag("CLEAR", 7)]), [["0", "Yellow flag", "Marshal sectors 6–7 · cleared"]]);
    assert.deepEqual(yellows([...messages, flag("CLEAR", 7, { lap: 3 })]), [
      ["0", "Yellow flag", "Marshal sectors 6–7 · cleared on lap 3"],
    ]);
  });

  it("clears everything when the track is clear", () => {
    const messages = [flag("YELLOW", 2), flag("YELLOW", 9), flag("CLEAR", undefined, { message: "TRACK CLEAR" })];
    assert.deepEqual(yellows(messages), [
      ["2", "Track clear", undefined],
      ["1", "Yellow flag", "Marshal sector 9 · cleared"],
      ["0", "Yellow flag", "Marshal sector 2 · cleared"],
    ]);
  });

  it("goes on with an entry that was clear for a moment, but not for longer", () => {
    const messages = (reopenedT) => [flag("YELLOW", 6), flag("CLEAR", 6), flag("YELLOW", 6, { t: reopenedT })];
    assert.deepEqual(yellows(messages(20 * SECOND)), [["0", "Yellow flag", "Marshal sector 6"]]);
    assert.deepEqual(yellows(messages(60 * SECOND)), [
      ["2", "Yellow flag", "Marshal sector 6"],
      ["0", "Yellow flag", "Marshal sector 6 · cleared"],
    ]);
  });

  it("moves an entry to the top when it's yellow again, with the new lap", () => {
    const clear = flag("CLEAR", undefined, { message: "TRACK CLEAR" });
    const latest = (messages) => entriesOf(messages).map(({ id, lap, title, note }) => [id, lap, title, note]);
    assert.deepEqual(latest([flag("YELLOW", 6), clear, flag("YELLOW", 6, { lap: 2 })]), [
      ["0", 2, "Yellow flag", "Marshal sector 6"],
      ["1", 1, "Track clear", undefined],
    ]);
    assert.deepEqual(latest([flag("YELLOW", 6), safetyCar("VSC DEPLOYED", "VSC"), flag("YELLOW", 7)]), [
      ["0", 1, "Yellow flag", "Marshal sectors 6–7"],
      ["1", 1, "Virtual safety car deployed", undefined],
    ]);
  });

  it("names the turns when the track is known, and joins sectors over the finish line", () => {
    const track = { count: 9, placeOf: (sectors) => ({ turns: `Turns ${sectors.join("+")}`, sectors: "Sector 2" }) };
    assert.deepEqual(yellows([flag("YELLOW", 9), flag("YELLOW", 1)], { track }), [
      ["0", "Yellow flag, Turns 9+1", "Sector 2"],
    ]);
  });

  it("says where it's yellow until that is clear", () => {
    const track = { count: 9, placeOf: ([sector]) => ({ turns: `Turn ${sector}`, sectors: "Sector 2" }) };
    const messages = [flag("YELLOW", 2), flag("YELLOW", 6), flag("CLEAR", 6)];
    assert.deepEqual(
      entriesOf(messages, { track }).map((entry) => entry.yellowAt),
      [undefined, "Turn 2"],
    );
  });

  it("reads a yellow flag without a sector", () => {
    assert.deepEqual(parse(flag("YELLOW", undefined, { message: "YELLOW FLAG" })), ["yellow", "Yellow flag", undefined]);
  });
});

describe("filterRaceControl", () => {
  const entries = entriesOf([
    safetyCar("SAFETY CAR DEPLOYED", "SAFETY CAR"),
    flag("YELLOW", 6),
    other("INCIDENT INVOLVING CAR 31 (NAS) NOTED - UNSAFE RELEASE (15:45:40)"),
    other("FIA STEWARDS: 5 SECOND TIME PENALTY FOR CAR 31 (NAS) - UNSAFE RELEASE (15:45:40)"),
    other("CAR 7 (MRE) TIME 1:53.978 DELETED - TRACK LIMITS AT TURN 4 LAP 5 15:14:32"),
    other("OVERTAKE ENABLED"),
  ]);
  const kinds = (filter) => filterRaceControl(entries, filter).map((entry) => entry.kind);

  it("keeps everything, or the kinds of one filter", () => {
    assert.deepEqual(kinds("All"), ["overtake", "deleted", "penalty", "incident", "yellow", "safetyCar"]);
    assert.deepEqual(kinds("Flags"), ["yellow", "safetyCar"]);
    assert.deepEqual(kinds("Incidents"), ["incident"]);
    assert.deepEqual(kinds("Penalties"), ["deleted", "penalty"]);
  });
});
