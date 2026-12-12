// A made-up race for the assistant's tests. The repository is public, so no recorded F1 data:
// fictional drivers, teams and times.

const driver = (number, code, firstName, lastName, team) => ({
  number,
  code,
  firstName,
  lastName,
  team,
  teamColour: "777777",
  headshotUrl: null,
});

export const session = {
  id: "test",
  name: "Race",
  meeting: "Fictional Grand Prix",
  circuitId: "nowhere",
  startUtc: "2026-01-01T13:00:00Z",
  raceStartT: 0,
  endT: 0,
  totalLaps: 10,
  drivers: [
    driver("7", "OKO", "Oskar", "Okonkwo", "Aster Racing"),
    driver("23", "KOV", "Luka", "Kovač", "Fjord GP"),
    driver("11", "VRN", "Elias", "Varen", "Aster Racing"),
    driver("4", "LIN", "Nora", "Lindqvist", "Cobalt"),
    driver("30", "SAT", "Kenji", "Sato", "Borealis"),
    driver("12", "OKJ", "Mira", "Okonjo", "Dune Motorsport"),
  ],
};

const lapHistory = (...laps) =>
  Object.fromEntries(laps.map(([ms, position], index) => [String(index + 1), { ms, position }]));

const state = (overrides) => ({
  position: null,
  grid: null,
  gapToLeader: null,
  interval: null,
  laps: 0,
  lastLapMs: null,
  bestLapMs: null,
  inPit: false,
  pitOut: false,
  retired: false,
  stopped: false,
  pitStopCount: 0,
  sectors: [],
  miniSectors: [],
  bestSectorsMs: [null, null, null],
  speedTrapKph: null,
  tyre: null,
  stints: {},
  pitStops: {},
  lapHistory: {},
  ...overrides,
});

const message = (lap, text, extra = {}) => ({ t: 0, utc: "", lap, category: "Other", message: text, ...extra });

// The leader has completed 6 laps and is on lap 7.
export const raceState = {
  lap: 7,
  totalLaps: 10,
  trackStatus: "green",
  sessionStatus: "started",
  weather: { rainfall: false, trackTempC: 31.6, airTempC: 19.2 },
  drivers: {
    // Gained a place, pitted on lap 3 from mediums to hards.
    7: state({
      position: 1,
      grid: 2,
      gapToLeader: { ms: 0, laps: 0 },
      interval: { ms: 0, laps: 0 },
      laps: 6,
      lastLapMs: 92_301,
      bestLapMs: 91_870,
      pitStopCount: 1,
      tyre: { compound: "HARD", new: true, ageLaps: 3 },
      stints: {
        0: { compound: "MEDIUM", new: true, startLaps: 0, totalLaps: 3 },
        1: { compound: "HARD", new: true, startLaps: 0, totalLaps: 3 },
      },
      pitStops: { 0: { lap: 3, stopMs: 2_412, laneMs: 21_305, utc: "" } },
      lapHistory: lapHistory([95_002, 2], [93_110, 1], [114_500, 3], [96_400, 2], [91_870, 1], [92_301, 1]),
    }),
    // Lost a place, no stop yet.
    23: state({
      position: 2,
      grid: 1,
      gapToLeader: { ms: 1_104, laps: 0 },
      interval: { ms: 1_104, laps: 0 },
      laps: 6,
      lastLapMs: 92_550,
      bestLapMs: 92_010,
      tyre: { compound: "SOFT", new: true, ageLaps: 6 },
      stints: { 0: { compound: "SOFT", new: true, startLaps: 0, totalLaps: 6 } },
      lapHistory: lapHistory([94_800, 1], [93_300, 2], [93_000, 1], [92_900, 1], [92_010, 2], [92_550, 2]),
    }),
    // No grid position, and a pit stop whose lap the feed didn't give.
    11: state({
      position: 3,
      gapToLeader: { ms: 64_213, laps: 0 },
      interval: { ms: 63_109, laps: 0 },
      laps: 6,
      lastLapMs: 93_000,
      bestLapMs: 92_800,
      pitStopCount: 1,
      tyre: { compound: "HARD", new: true, ageLaps: 2 },
      stints: {
        0: { compound: "MEDIUM", new: false, startLaps: 2, totalLaps: 6 },
        1: { compound: "HARD", new: true, startLaps: 0, totalLaps: 2 },
      },
      pitStops: { 0: { lap: null, stopMs: null, laneMs: 22_000, utc: "" } },
    }),
    // Lapped, same place as the start, no lap times.
    4: state({
      position: 4,
      grid: 4,
      gapToLeader: { ms: null, laps: 1 },
      interval: { ms: null, laps: 1 },
      laps: 5,
      tyre: { compound: "MEDIUM", new: false, ageLaps: 9 },
      stints: { 0: { compound: "MEDIUM", new: false, startLaps: 4, totalLaps: 9 } },
    }),
    // Stopped on lap 2 and retired.
    30: state({
      position: 5,
      grid: 3,
      laps: 1,
      retired: true,
      bestLapMs: 94_000,
      tyre: { compound: "SOFT", new: true, ageLaps: 1 },
      stints: { 0: { compound: "SOFT", new: true, startLaps: 0, totalLaps: 1 } },
    }),
    // No position yet.
    12: state({ grid: 6 }),
  },
  raceControl: {
    0: message(null, "GREEN LIGHT - PIT EXIT OPEN"),
    1: message(1, "CAR 23 (KOV) TIME 1:45.123 DELETED - TRACK LIMITS AT TURN 4 LAP 1 13:03:12", {
      racingNumber: "23",
    }),
    2: message(2, "CAR 30 (SAT) STOPPED AT TURN 9"),
    3: message(2, "SAFETY CAR DEPLOYED", { category: "SafetyCar", status: "DEPLOYED", mode: "SAFETY CAR" }),
    4: message(4, "SAFETY CAR IN THIS LAP", { category: "SafetyCar", status: "IN THIS LAP", mode: "SAFETY CAR" }),
    5: message(5, "FIA STEWARDS: 5 SECOND TIME PENALTY FOR CAR 7 (OKO) - CAUSING A COLLISION"),
    6: message(5, "WAVED BLUE FLAG FOR CAR 4 (LIN) TIMED AT 13:20:01", {
      category: "Flag",
      flag: "BLUE",
      racingNumber: "4",
    }),
    7: message(1, "TURN 1 INCIDENT INVOLVING CARS 7 (OKO) AND 23 (KOV) NOTED - CAUSING A COLLISION (13:02:40)"),
    8: message(2, "FIA STEWARDS: TURN 1 INCIDENT INVOLVING CARS 7 (OKO) AND 23 (KOV) UNDER INVESTIGATION - CAUSING A COLLISION (13:02:40)"),
    9: message(2, "DOUBLE YELLOW IN TRACK SECTOR 9", { category: "Flag", flag: "DOUBLE YELLOW", scope: "Sector" }),
    10: message(6, "FIA STEWARDS: PENALTY SERVED - 5 SECOND TIME PENALTY FOR CAR 7 (OKO) - CAUSING A COLLISION"),
  },
};
