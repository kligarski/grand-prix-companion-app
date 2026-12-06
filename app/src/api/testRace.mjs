// A small made-up race for the tests, with only the fields the timing code reads: six drivers on lap 5 of 20,
// running ABE, BRO, CAR, DUN, EVA, FOX, with FOX a lap down on tyres the feed doesn't know yet.

export const session = {
  meeting: "Test Grand Prix",
  drivers: [
    { number: "10", code: "ABE", lastName: "Abbott", teamColour: "AA0000" },
    { number: "20", code: "BRO", lastName: "Brook", teamColour: "00AA00" },
    { number: "30", code: "CAR", lastName: "Carter", teamColour: "0000AA" },
    { number: "40", code: "DUN", lastName: "Dunn", teamColour: "AAAA00" },
    { number: "50", code: "EVA", lastName: "Evans", teamColour: "00AAAA" },
    { number: "60", code: "FOX", lastName: "Fox", teamColour: "AA00AA" },
  ],
};

function driver(position, interval, compound) {
  const laps = 4;
  const lapHistory = {};
  for (let lap = 1; lap <= laps; lap++) lapHistory[lap] = { ms: 90_000 + position * 100, position };
  return {
    position,
    interval,
    laps,
    lapHistory,
    lastLapMs: null,
    bestLapMs: null,
    inPit: false,
    retired: false,
    stopped: false,
    pitStopCount: 0,
    sectors: [],
    miniSectors: [],
    bestSectorsMs: [],
    tyre: { compound, new: false, ageLaps: laps },
  };
}

/** The race on lap 5, under the safety car unless `changes` say otherwise. */
export function race(changes = {}) {
  return {
    lap: 5,
    totalLaps: 20,
    trackStatus: "sc",
    sessionStatus: "started",
    drivers: {
      10: driver(1, { ms: 0, laps: 0 }, "MEDIUM"),
      20: driver(2, { ms: 1200, laps: 0 }, "MEDIUM"),
      30: driver(3, { ms: 800, laps: 0 }, "HARD"),
      40: driver(4, { ms: 2500, laps: 0 }, "SOFT"),
      50: driver(5, { ms: 400, laps: 0 }, "HARD"),
      60: driver(6, { ms: null, laps: 1 }, "UNKNOWN"),
    },
    ...changes,
  };
}

/** `state` with the changes applied to one driver, keyed by number. */
export function withDriver(state, number, changes) {
  return { ...state, drivers: { ...state.drivers, [number]: { ...state.drivers[number], ...changes } } };
}
