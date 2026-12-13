// The live race as short plain-text answers to the assistant's tool calls. Small models are bad
// at comparing numbers across many rows and at arithmetic, so every query sorts, filters and
// works out differences here, and puts what was asked for first.

import type {
  Driver,
  DriverState,
  Gap,
  RaceControlMessage,
  SessionDetails,
  SessionState,
  TrackStatus,
  TyreCompound,
} from "@/api/protocol";
// The extension is spelled out so that `node --test` can load this file without a bundler.
import { formatLapTime } from "../api/timing.ts";

/** Most incident and penalty messages `raceEvents` lists, so a tool result stays small. */
const STEWARDS_LIMIT = 15;
/** Most other race control messages `raceEvents` lists. */
const OTHER_MESSAGES_LIMIT = 10;
/** Race control messages about one driver in `driverDetails`. */
const DRIVER_RACE_CONTROL = 3;
/** Laps `lapTable` gives when no range is asked for. */
const DEFAULT_LAPS = 10;
/** Laps `compareDrivers` compares pace over. */
const COMPARED_LAPS = 5;
/** A difference in average lap time `compareDrivers` calls the same pace. */
const SAME_PACE_MS = 50;
/** Position changes `raceEvents` lists, the biggest first. */
const POSITION_CHANGES_LIMIT = 8;

const TRACK_STATUS: Record<TrackStatus, string> = {
  green: "green flag",
  yellow: "yellow flag",
  sc: "safety car",
  vsc: "virtual safety car",
  vscEnding: "virtual safety car ending",
  red: "red flag",
};

// ---------- Drivers ----------

/** Lower case without diacritics, so "kovac" finds "Kovač". */
function normalise(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .trim();
}

/**
 * The drivers a tool call may mean: three-letter code, racing number ("1", "#44"), last, first or
 * full name (either way round), or a prefix of at least three letters of the last name. Failing
 * those, a code or number anywhere in it ("car 7", "Okonkwo (OKO)"). Case and diacritics don't
 * matter. One driver when it's clear, more when it's ambiguous, none when nobody matches.
 */
export function findDrivers(drivers: Driver[], query: string): Driver[] {
  const wanted = normalise(query).replace(/^#/, "").replace(/\s+/g, " ");
  if (!wanted) return [];
  const words = wanted.split(/[^a-z0-9]+/);

  // From the most to the least specific; the first rule with any match decides.
  const rules: ((driver: Driver) => boolean)[] = [
    (driver) => normalise(driver.code) === wanted || driver.number === wanted,
    (driver) =>
      normalise(`${driver.firstName} ${driver.lastName}`) === wanted ||
      normalise(`${driver.lastName} ${driver.firstName}`) === wanted,
    (driver) => normalise(driver.lastName) === wanted,
    (driver) => normalise(driver.firstName) === wanted,
    (driver) => wanted.length >= 3 && normalise(driver.lastName).startsWith(wanted),
    (driver) => words.includes(normalise(driver.code)) || words.includes(driver.number),
  ];
  for (const rule of rules) {
    const matches = drivers.filter(rule);
    if (matches.length > 0) return matches;
  }
  return [];
}

/** The one driver a query means, or null when nobody or more than one driver matches. */
export function findDriver(drivers: Driver[], query: string): Driver | null {
  const matches = findDrivers(drivers, query);
  return matches.length === 1 ? matches[0]! : null;
}

/** "VER Verstappen" */
function shortName(driver: Driver): string {
  return `${driver.code} ${driver.lastName}`;
}

/** "VER Max Verstappen (#1, Red Bull Racing)" */
function fullName(driver: Driver): string {
  return `${driver.code} ${driver.firstName} ${driver.lastName} (#${driver.number}, ${driver.team})`;
}

// ---------- Formatting ----------

/** "4.213s" under a minute, "1:04.213" above. */
function formatSeconds(ms: number): string {
  const time = formatLapTime(ms);
  return time.includes(":") ? time : `${time}s`;
}

/** "A", "A and B", "A, B and C" */
function listNames(names: string[]): string {
  return names.length <= 1 ? (names[0] ?? "") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
}

function capitalise(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function plural(count: number, word: string): string {
  return `${count} ${word}${count === 1 ? "" : "s"}`;
}

/** "4.213s" or "1 lap". null when there's no gap to show. */
function gapSize(gap: Gap): string | null {
  if (!gap) return null;
  if (gap.laps > 0) return plural(gap.laps, "lap");
  return gap.ms === null ? null : formatSeconds(gap.ms);
}

function compoundName(compound: TyreCompound): string {
  return compound === "UNKNOWN" ? "unknown compound" : compound;
}

/** "Lap 9: 5 SECOND TIME PENALTY FOR CAR 44 (HAM)", without the clock times race control adds. */
function formatMessage(message: RaceControlMessage): string {
  const text = message.message.replace(/\s*\(\d{1,2}:\d{2}:\d{2}\)|\s+(TIMED AT )?\d{1,2}:\d{2}:\d{2}$/g, "");
  return message.lap === null ? text : `Lap ${message.lap}: ${text}`;
}

function sortedValues<T>(record: Record<string, T>): T[] {
  return Object.entries(record)
    .sort(([a], [b]) => Number(a) - Number(b))
    .map(([, value]) => value);
}

/** Race control messages in the order they came, by lap; the ones before the start first. */
function raceControl(state: SessionState): RaceControlMessage[] {
  // The sort is stable, so messages in the same lap keep the feed's order.
  return sortedValues(state.raceControl).sort((a, b) => (a.lap ?? 0) - (b.lap ?? 0));
}

function isOut(state: DriverState): boolean {
  return state.retired || state.stopped;
}

function isFinished(state: SessionState): boolean {
  return state.sessionStatus === "finished" || state.sessionStatus === "finalised";
}

/**
 * Laps left, counting the one the leader is on: after the leader completes lap L of T, T - L. The
 * leader's completed laps come from the leader's timing, else from the feed's lap counter, which
 * is the lap the leader is on.
 */
function lapsToGo(state: SessionState): number {
  const leader = Object.values(state.drivers).find((driver) => driver.position === 1);
  const completed = leader ? leader.laps : Math.max(state.lap - 1, 0);
  return state.totalLaps - completed;
}

/** Blue flags come several a lap late in a race and rarely matter to a question. */
function isBlueFlag(message: RaceControlMessage): boolean {
  return message.flag === "BLUE";
}

/**
 * Blue flags, yellow and clear flags for one sector, "track clear" and deleted lap times: dozens a
 * race, and rarely what a question is about, so `raceEvents` only counts them unless it's about one
 * driver.
 */
function isRoutine(message: RaceControlMessage): boolean {
  return (
    isBlueFlag(message) ||
    message.scope === "Sector" ||
    (message.flag === "CLEAR" && message.scope === "Track") ||
    /\bDELETED\b/.test(message.message)
  );
}

/** Incidents, investigations and penalties: what the stewards deal with. */
function isStewards(message: RaceControlMessage): boolean {
  return /\b(INCIDENT|PENALTY|STEWARDS|INVESTIGAT)/.test(message.message);
}

function isRedFlag(message: RaceControlMessage): boolean {
  return message.flag === "RED" || /\bRED FLAG\b/.test(message.message);
}

function isSafetyCar(message: RaceControlMessage): boolean {
  return message.category === "SafetyCar" || isRedFlag(message);
}

/** How far the stewards got with an incident, as race control words it. */
const STEWARDS_STATUS =
  /\s*\b(NOTED|UNDER INVESTIGATION|WILL BE INVESTIGATED AFTER THE RACE|REVIEWED NO FURTHER INVESTIGATION|NO FURTHER INVESTIGATION|NO FURTHER ACTION|NO INVESTIGATION NECESSARY)\b/;

/**
 * Incidents and penalties with all their steps on one line, in the order they started: "TURN 6
 * INCIDENT INVOLVING CARS 44 (HAM) AND 63 (RUS) - CAUSING A COLLISION: noted lap 2, under
 * investigation lap 3" and "5 SECOND TIME PENALTY FOR CAR 44 (HAM) - CAUSING A COLLISION: given
 * lap 9, served lap 22". Race control repeats an incident's words at every step, so those words,
 * without the step, say which incident a message is about.
 */
function stewardsCases(messages: RaceControlMessage[]): string[] {
  const cases = new Map<string, string[]>();
  for (const message of messages) {
    let text = formatMessage({ ...message, lap: null }).replace(/^FIA STEWARDS:\s*/, "");
    let step: string;
    if (/^PENALTY SERVED\s*-\s*/.test(text)) {
      text = text.replace(/^PENALTY SERVED\s*-\s*/, "");
      step = "served";
    } else if (STEWARDS_STATUS.test(text)) {
      step = text.match(STEWARDS_STATUS)![1]!.toLowerCase();
      text = text.replace(STEWARDS_STATUS, "");
    } else {
      step = /PENALTY|REPRIMAND|DISQUALIF/.test(text) ? "given" : "message";
    }
    const at = message.lap === null ? step : `${step} lap ${message.lap}`;
    // Race control sometimes leaves the reason off when a penalty is served.
    const key = step === "served" ? ([...cases.keys()].findLast((known) => known.startsWith(text)) ?? text) : text;
    cases.set(key, [...(cases.get(key) ?? []), at]);
  }
  return [...cases].map(([text, steps]) => `${text}: ${steps.join(", ")}`);
}

/** What usually brings out a safety car, when race control says it in the same lap. */
const TRACK_HAZARD = /MARSHAL|RECOVERY|DEBRIS|STOPPED|CRASH|BARRIER|FIRE|OIL/;

type Neutralisation = { kind: string; from: number; to: number | null };

/** Racing starts again after a red flag. */
const RESTART = /\b(STANDING|ROLLING) START\b|\bRACE RESUMED\b/;

/**
 * Safety car, virtual safety car and red flag periods, from the messages that start and end them.
 * Only one is on at a time: a new one, a restart or the chequered flag ends the one before. `to`
 * is null while one is still on.
 */
function neutralisations(messages: RaceControlMessage[]): Neutralisation[] {
  const periods: Neutralisation[] = [];
  for (const message of messages) {
    if (message.lap === null) continue;
    const text = message.message.toUpperCase();
    const current = periods.at(-1)?.to === null ? periods.at(-1)! : undefined;
    const start = (kind: string) => {
      if (current?.kind === kind) return;
      if (current) current.to = message.lap;
      periods.push({ kind, from: message.lap!, to: null });
    };
    if (isRedFlag(message)) start("red flag");
    else if (message.category === "SafetyCar") {
      const kind = /\bVSC\b|VIRTUAL/.test(text) ? "virtual safety car" : "safety car";
      if (/DEPLOYED/.test(text)) start(kind);
      else if (current?.kind === kind && /ENDING|IN THIS LAP|ENDED|WITHDRAWN/.test(text)) current.to = message.lap;
    } else if (
      current &&
      (message.flag === "CHEQUERED" ||
        (current.kind === "red flag" && (RESTART.test(text) || (message.flag === "GREEN" && message.scope === "Track"))))
    ) {
      current.to = message.lap;
    }
  }
  return periods;
}

/** The latest `limit` messages, and a note saying how many older ones were left out. */
function latest(messages: RaceControlMessage[], limit: number, hint = ""): string[] {
  if (messages.length <= limit) return messages.map(formatMessage);
  const dropped = messages.length - limit;
  return [...messages.slice(-limit).map(formatMessage), `(${plural(dropped, "older message")} left out${hint})`];
}

function isAbout(message: RaceControlMessage, driver: Driver): boolean {
  return message.racingNumber === driver.number || message.message.toUpperCase().includes(`(${driver.code})`);
}

type Row = { driver: Driver; state: DriverState };

/** Every driver with timing, in running order; drivers without a position last, in feed order. */
function runningOrder(session: SessionDetails, state: SessionState): Row[] {
  return (
    session.drivers
      .flatMap((driver) => {
        const driverState = state.drivers[driver.number];
        return driverState ? [{ driver, state: driverState }] : [];
      })
      // Two drivers without a position give NaN, so `|| 0` keeps them in feed order (the sort is stable).
      .sort((a, b) => (a.state.position ?? Infinity) - (b.state.position ?? Infinity) || 0)
  );
}

/** "P4", or "P?" before the feed gives one. */
function positionLabel(state: DriverState): string {
  return state.position === null ? "P?" : `P${state.position}`;
}

/** "retired after 13 laps", or null while the car is running. */
function outReason(state: DriverState): string | null {
  if (state.retired) return `retired after ${plural(state.laps, "lap")}`;
  if (state.stopped) return `stopped after ${plural(state.laps, "lap")}`;
  return null;
}

/** "HARD tyres that have done 5 laps": their age, which a small model once read as laps left. */
function tyreText(state: DriverState): string | null {
  if (!state.tyre) return null;
  return `${compoundName(state.tyre.compound)} tyres that have done ${plural(state.tyre.ageLaps, "lap")}`;
}

/** The laps of the driver's pit stops the feed gave a lap for. */
function pitLaps(state: DriverState): number[] {
  return sortedValues(state.pitStops).flatMap((stop) => (stop.lap === null ? [] : [stop.lap]));
}

/** "no stops", "1 stop (lap 20)", "3 stops (laps 1, 2, 20)" */
function stopsText(state: DriverState): string {
  if (state.pitStopCount === 0) return "no stops";
  const laps = pitLaps(state);
  const stops = plural(state.pitStopCount, "stop");
  if (laps.length === 0) return stops;
  return `${stops} (${laps.length === 1 ? "lap" : "laps"} ${laps.join(", ")})`;
}

/** Places gained since the start, negative when lost; null without both positions. */
function placesGained(state: DriverState): number | null {
  if (!state.grid || state.position === null || isOut(state)) return null;
  return state.grid - state.position;
}

/** "started P2, up 2 places", "started P4, same place", or "no grid position". */
/** "P21 on the grid, 15 places gained since", or "no grid position". */
function startText(state: DriverState): string {
  if (!state.grid) return "no grid position";
  const change = placesGained(state);
  const start = `P${state.grid} on the grid`;
  if (change === null) return start;
  if (change > 0) return `${start}, ${plural(change, "place")} gained since`;
  if (change < 0) return `${start}, ${plural(-change, "place")} lost since`;
  return `${start}, the same place now`;
}

/** Each completed lap with its number, in order. */
function lapRecords(state: DriverState): { lap: number; ms: number | null; position: number | null }[] {
  return Object.entries(state.lapHistory)
    .map(([lap, record]) => ({ lap: Number(lap), ...record }))
    .filter((record) => Number.isFinite(record.lap))
    .sort((a, b) => a.lap - b.lap);
}

/** The lap a driver set their best time on, when the lap history has it. */
function bestLapNumber(state: DriverState): number | null {
  if (state.bestLapMs === null) return null;
  return lapRecords(state).find((record) => record.ms === state.bestLapMs)?.lap ?? null;
}

/** The race's fastest lap so far and who set it, null before anyone has set a time. */
function fastestLap(rows: Row[]): { ms: number; drivers: Driver[] } | null {
  const times = rows.flatMap((row) => (row.state.bestLapMs === null ? [] : [row.state.bestLapMs]));
  if (times.length === 0) return null;
  const ms = Math.min(...times);
  return { ms, drivers: rows.filter((row) => row.state.bestLapMs === ms).map((row) => row.driver) };
}

/** "lap 23 of 44" */
function lapOf(state: SessionState): string {
  return `lap ${state.lap} of ${state.totalLaps}`;
}

// ---------- The race now ----------

/**
 * One line sent with every question: where the race is, who leads, the fastest lap, the track
 * status, the weather and the safety cars so far, as a broadcast shows them, so "how many laps are
 * left" or "who's leading" need no tool.
 */
export function headerLine(session: SessionDetails, state: SessionState): string {
  const toGo = lapsToGo(state);
  const weather = state.weather;
  const messages = raceControl(state);
  const rows = runningOrder(session, state);
  const periods = neutralisations(messages).map((period) => neutralisationText(period, messages, rows, isFinished(state)));
  // The model can't look up a driver by position, so it would guess who leads.
  const leader = rows.find((row) => row.state.position === 1 && !isOut(row.state));
  const fastest = fastestLap(rows);
  const fastestLapNumber = fastest?.drivers.length === 1 ? bestLapNumber(state.drivers[fastest.drivers[0]!.number]!) : null;
  const fastestOn = fastestLapNumber === null ? "" : ` on lap ${fastestLapNumber}`;
  const parts = [
    `${session.meeting}, ${session.name}`,
    lapOf(state),
    !isFinished(state) && toGo === 1 && "final lap",
    !isFinished(state) && toGo > 1 && `${toGo} laps to go`,
    leader && `leader: ${shortName(leader.driver)}, ${leadText(rows)}`,
    fastest && `fastest lap: ${listNames(fastest.drivers.map(shortName))} ${formatLapTime(fastest.ms)}${fastestOn}`,
    `track: ${TRACK_STATUS[state.trackStatus] ?? state.trackStatus}`,
    state.sessionStatus === "inactive" && "not started yet",
    isFinished(state) && "race finished",
    weather && (weather.rainfall ? "raining" : "dry"),
    weather?.trackTempC != null && `track ${Math.round(weather.trackTempC)}°C`,
    weather?.airTempC != null && `air ${Math.round(weather.airTempC)}°C`,
    `safety cars and red flags so far: ${periods.length > 0 ? periods.join("; ") : "none"}`,
  ];
  return parts.filter(Boolean).join(" | ");
}

// ---------- Rankings ----------

export const RANKINGS = [
  "position",
  "closest_gap",
  "oldest_tyres",
  "fastest_lap",
  "fastest_last_lap",
  "places_gained",
  "places_lost",
  "most_pit_stops",
  "fewest_pit_stops",
] as const;

export type Ranking = (typeof RANKINGS)[number];

type Ranked = { row: Row; value: number; text: string };

type RankingRule = {
  title: string;
  /** Said instead of an empty list. */
  none: string;
  rank: (rows: Row[], state: SessionState) => Ranked[];
};

/** `rows` with a value, best first by `order`. Rows without a value are left out. */
function rankBy(
  rows: Row[],
  value: (row: Row) => number | null,
  order: "ascending" | "descending",
  text: (row: Row, value: number) => string,
): Ranked[] {
  return rows
    .flatMap((row) => {
      const result = value(row);
      return result === null ? [] : [{ row, value: result, text: text(row, result) }];
    })
    .sort((a, b) => (order === "ascending" ? a.value - b.value : b.value - a.value));
}

const running = (rows: Row[]) => rows.filter((row) => !isOut(row.state));

/** "leading by 1.991s over ANT Antonelli (P2)", or "leading" when the gap isn't known. */
function leadText(rows: Row[]): string {
  const second = rows.find((row) => row.state.position === 2 && !isOut(row.state));
  const lead = second ? gapSize(second.state.interval) : null;
  return second && lead ? `leading by ${lead} over ${shortName(second.driver)} (P2)` : "leading";
}

/** "1.104s behind the leader, 1.104s behind the car ahead", or the lead for the leader. */
function gapText(rows: Row[], state: DriverState): string | null {
  if (state.position === 1) return leadText(rows);
  const toLeader = gapSize(state.gapToLeader);
  const toAhead = gapSize(state.interval);
  const parts = [toLeader && `${toLeader} behind the leader`, toAhead && `${toAhead} behind the car ahead`];
  const text = parts.filter(Boolean).join(", ");
  return text || null;
}

const RANKING_RULES: Record<Ranking, RankingRule> = {
  position: {
    title: "Running order",
    none: "No running order yet.",
    // Cars out of the race keep the last place the feed gave them.
    rank: (rows) =>
      rows.map((row, index) => ({
        row,
        value: index,
        text: [
          outReason(row.state) ? `OUT, ${outReason(row.state)}` : gapText(rows, row.state),
          !isOut(row.state) && row.state.inPit && "in the pits",
          !isOut(row.state) && tyreText(row.state),
          stopsText(row.state),
        ]
          .filter(Boolean)
          .join(" | "),
      })),
  },
  closest_gap: {
    title: "Closest gaps to the car ahead, smallest first",
    none: "No gaps in seconds yet.",
    rank: (rows) => {
      const order = running(rows);
      return rankBy(
        order,
        (row) =>
          row.state.position !== null && row.state.position > 1 && row.state.interval?.laps === 0
            ? row.state.interval.ms
            : null,
        "ascending",
        (row, ms) => {
          const ahead = order.find((other) => other.state.position === row.state.position! - 1);
          return `${formatSeconds(ms)} behind ${ahead ? `${shortName(ahead.driver)} (P${ahead.state.position})` : "the car ahead"}`;
        },
      );
    },
  },
  oldest_tyres: {
    title: "Tyre age, oldest first",
    none: "No tyre data yet.",
    rank: (rows) =>
      rankBy(
        running(rows),
        (row) => row.state.tyre?.ageLaps ?? null,
        "descending",
        (row) => `${tyreText(row.state)}, ${stopsText(row.state)}`,
      ),
  },
  fastest_lap: {
    title: "Best lap of each driver, fastest first",
    none: "No lap times yet.",
    rank: (rows) =>
      rankBy(rows, (row) => row.state.bestLapMs, "ascending", (row, ms) => {
        const lap = bestLapNumber(row.state);
        return `${formatLapTime(ms)}${lap === null ? "" : ` on lap ${lap}`}`;
      }),
  },
  fastest_last_lap: {
    title: "Last lap times, fastest first",
    none: "No lap times yet.",
    rank: (rows) =>
      rankBy(running(rows), (row) => row.state.lastLapMs, "ascending", (_row, ms) => formatLapTime(ms)),
  },
  places_gained: {
    title: "Places gained since the start, most first",
    none: "Nobody has gained places since the start.",
    rank: (rows) =>
      rankBy(
        rows,
        (row) => {
          const change = placesGained(row.state);
          return change !== null && change > 0 ? change : null;
        },
        "descending",
        (row, change) => `up ${plural(change, "place")}, started P${row.state.grid}`,
      ),
  },
  places_lost: {
    title: "Places lost since the start, most first",
    none: "Nobody has lost places since the start.",
    rank: (rows) =>
      rankBy(
        rows,
        (row) => {
          const change = placesGained(row.state);
          return change !== null && change < 0 ? -change : null;
        },
        "descending",
        (row, lost) => `down ${plural(lost, "place")}, started P${row.state.grid}`,
      ),
  },
  most_pit_stops: {
    title: "Pit stops, most first",
    none: "No pit stop data yet.",
    rank: (rows) =>
      rankBy(rows, (row) => row.state.pitStopCount, "descending", (row) => stopsText(row.state)),
  },
  fewest_pit_stops: {
    title: "Pit stops, fewest first",
    none: "No pit stop data yet.",
    rank: (rows) =>
      rankBy(
        running(rows),
        (row) => row.state.pitStopCount,
        "ascending",
        (row) => [stopsText(row.state), tyreText(row.state)].filter(Boolean).join(", "),
      ),
  },
};

/**
 * Drivers ranked by `by`, the top `limit`, each with the value it's ranked by. Equal values are
 * marked as ties, so the model doesn't name one driver where several share the top.
 */
export function rankDrivers(session: SessionDetails, state: SessionState, by: Ranking, limit = 5): string {
  const rule = RANKING_RULES[by];
  const ranked = rule.rank(runningOrder(session, state), state);
  if (ranked.length === 0) return rule.none;

  const shown = ranked.slice(0, Math.max(1, Math.min(limit, ranked.length)));
  const tied = (entry: Ranked) => by !== "position" && ranked.filter((other) => other.value === entry.value).length > 1;
  const lines = shown.map(
    (entry, index) =>
      `${index + 1}. ${shortName(entry.row.driver)} (${positionLabel(entry.row.state)}): ${entry.text}${tied(entry) ? " (tied)" : ""}`,
  );
  const more = ranked.length - shown.length;
  // Said in words first, as a small model tends to name only the first line.
  const first = ranked.filter((entry) => entry.value === ranked[0]!.value);
  const tiedFirst =
    by !== "position" && first.length > 1
      ? [`Tied for first: ${listNames(first.map((entry) => shortName(entry.row.driver)))}`]
      : [];
  return [
    `${rule.title}:`,
    ...tiedFirst,
    ...lines,
    ...(more > 0 ? [`(${plural(more, "more driver")} not shown)`] : []),
  ].join("\n");
}

// ---------- One driver ----------

type StintRange = { from: number; to: number };

/**
 * The laps each stint covered: as many as the tyres aged in it. The pit stop after it says
 * exactly where it ended, but the feed doesn't always pair stints and stops (a tyre change under
 * a red flag has no stop), so its lap only counts when it's within a lap of the tyre age. The last
 * stint runs to now.
 */
function stintRanges(state: DriverState): StintRange[] {
  const stints = sortedValues(state.stints);
  const stops = sortedValues(state.pitStops);
  let from = 1;
  return stints.map((stint, index) => {
    const isLast = index === stints.length - 1;
    const byTyreAge = from + (stint.totalLaps - stint.startLaps) - 1;
    const pitLap = stops[index]?.lap ?? null;
    const byPitLap = pitLap !== null && Math.abs(pitLap - byTyreAge) <= 1 ? pitLap : null;
    const to = isLast ? Math.max(state.laps, from - 1) : (byPitLap ?? byTyreAge);
    const range = { from, to };
    from = to + 1;
    return range;
  });
}

/** "MEDIUM new laps 1-17, HARD new laps 18-23 (current)" */
function stintsText(state: DriverState): string {
  const stints = sortedValues(state.stints);
  if (stints.length === 0) return "none recorded";
  const ranges = stintRanges(state);
  return stints
    .map((stint, index) => {
      const { from, to } = ranges[index]!;
      const laps = to < from ? `from lap ${from}` : to === from ? `lap ${from}` : `laps ${from}-${to}`;
      const fitted = stint.new ? "new" : `used (${plural(stint.startLaps, "lap")} old)`;
      const current = index === stints.length - 1 && !isOut(state) ? " (current)" : "";
      return `${compoundName(stint.compound)} ${fitted} ${laps}${current}`;
    })
    .join(", ");
}

/** "lap 17 (stationary 2.300s, pit lane 23.164s)", for each stop. */
function pitStopsText(state: DriverState): string {
  const stops = sortedValues(state.pitStops);
  if (stops.length === 0) return "none";
  return stops
    .map((stop) => {
      const times = [
        stop.stopMs !== null && `stationary ${formatSeconds(stop.stopMs)}`,
        stop.laneMs !== null && `pit lane ${formatSeconds(stop.laneMs)}`,
      ].filter(Boolean);
      const lap = stop.lap === null ? "lap unknown" : `lap ${stop.lap}`;
      return times.length > 0 ? `${lap} (${times.join(", ")})` : lap;
    })
    .join("; ");
}

/**
 * The cars just ahead and just behind, one line each, so a small model can't mix up who is in
 * front: "Car ahead: ANT Antonelli (P3), 3.899s in front" and "Car behind: PIA Piastri (P5),
 * 1.111s back".
 */
function neighbourLines(rows: Row[], row: Row): string[] {
  const position = row.state.position;
  if (position === null || isOut(row.state)) return [];
  const ahead = rows.find((other) => other.state.position === position - 1 && !isOut(other.state));
  const behind = rows.find((other) => other.state.position === position + 1 && !isOut(other.state));
  const toAhead = gapSize(row.state.interval);
  const toBehind = behind ? gapSize(behind.state.interval) : null;
  return [
    ahead && toAhead && `Car ahead: ${shortName(ahead.driver)} (P${position - 1}), ${toAhead} in front`,
    behind && toBehind && `Car behind: ${shortName(behind.driver)} (P${position + 1}), ${toBehind} back`,
  ].filter((line): line is string => Boolean(line));
}

/** Where one driver is and how their race has gone, for the `get_driver` tool. */
export function driverDetails(session: SessionDetails, state: SessionState, driver: Driver): string {
  const driverState = state.drivers[driver.number];
  if (!driverState) return `No timing data for ${driver.code}.`;
  const rows = runningOrder(session, state);
  const row = { driver, state: driverState };
  const out = outReason(driverState);
  const fastest = fastestLap(rows);
  const bestLap = bestLapNumber(driverState);
  const messages = raceControl(state).filter((message) => isAbout(message, driver) && !isBlueFlag(message));
  const lapTimes = [
    !out && driverState.lastLapMs !== null && `last ${formatLapTime(driverState.lastLapMs)}`,
    driverState.bestLapMs !== null &&
      `best ${formatLapTime(driverState.bestLapMs)}${bestLap === null ? "" : ` on lap ${bestLap}`}`,
  ]
    .filter(Boolean)
    .join(", ");
  const gapToLeader = gapSize(driverState.gapToLeader);

  const lines = [
    fullName(driver),
    out
      ? `Out of the race: ${out}. Start: ${startText(driverState)}`
      : `Position now: ${positionLabel(driverState)}${driverState.inPit ? ", in the pits" : ""}`,
    !out && `Start: ${startText(driverState)}`,
    !out && driverState.position !== 1 && gapToLeader && `Gap to the leader: ${gapToLeader}`,
    !out && driverState.position === 1 && `${capitalise(leadText(rows))}`,
    ...neighbourLines(rows, row),
    !out && tyreText(driverState) && `Tyres: ${tyreText(driverState)} (${driverState.tyre!.new ? "new" : "used"} when fitted)`,
    `Stints: ${stintsText(driverState)}`,
    `Pit stops: ${pitStopsText(driverState)}`,
    lapTimes && `Lap times: ${lapTimes}`,
    fastest &&
      (fastest.drivers.some((other) => other.number === driver.number)
        ? `${driver.code} has the fastest lap of the race`
        : `Fastest lap of the race: ${fastest.drivers.map(shortName).join(", ")} ${formatLapTime(fastest.ms)}`),
    messages.length > 0
      ? `Race control about ${driver.code}, latest first:\n${messages.slice(-DRIVER_RACE_CONTROL).reverse().map(formatMessage).join("\n")}`
      : `Race control about ${driver.code}: none`,
  ];
  return lines.filter(Boolean).join("\n");
}

// ---------- Two drivers ----------

/** "P2 | HARD tyres, 22 laps old | no stops | last 1:50.733, best 1:50.663" */
function compareLine(row: Row): string {
  const out = outReason(row.state);
  return [
    `${shortName(row.driver)}: ${positionLabel(row.state)}`,
    out ? `OUT, ${out}` : tyreText(row.state),
    stopsText(row.state),
    [
      !out && row.state.lastLapMs !== null && `last ${formatLapTime(row.state.lastLapMs)}`,
      row.state.bestLapMs !== null && `best ${formatLapTime(row.state.bestLapMs)}`,
    ]
      .filter(Boolean)
      .join(", "),
  ]
    .filter(Boolean)
    .join(" | ");
}

/**
 * How far `behind` is behind `ahead` now: "6.213s" or "1 lap", null when the feed can't say. Cars
 * next to each other have the interval; for others the difference of their gaps to the leader,
 * which the feed only gives in seconds while neither is lapped.
 */
function gapBetween(ahead: DriverState, behind: DriverState): string | null {
  if (ahead.position !== null && behind.position === ahead.position + 1) return gapSize(behind.interval);
  const a = ahead.gapToLeader;
  const b = behind.gapToLeader;
  if (ahead.position === 1 && b) return gapSize(b);
  if (!a || !b || a.laps > 0 || b.laps > 0 || a.ms === null || b.ms === null) return null;
  return formatSeconds(Math.abs(b.ms - a.ms));
}

/**
 * Two drivers side by side, for the `compare_drivers` tool: the gap between them now, and how
 * much it changed over the last laps both completed, worked out from their lap times.
 */
export function compareDrivers(session: SessionDetails, state: SessionState, first: Driver, second: Driver): string {
  const firstState = state.drivers[first.number];
  const secondState = state.drivers[second.number];
  if (!firstState || !secondState) return `No timing data for ${!firstState ? first.code : second.code}.`;
  if (first.number === second.number) return `Both are ${first.code}; name two different drivers.`;

  const a = { driver: first, state: firstState };
  const b = { driver: second, state: secondState };
  const lines = [`${first.code} and ${second.code}`, compareLine(a), compareLine(b)];

  if (isOut(firstState) || isOut(secondState)) return lines.join("\n");
  const [ahead, behind] =
    (firstState.position ?? Infinity) <= (secondState.position ?? Infinity) ? [a, b] : [b, a];
  const gap = gapBetween(ahead.state, behind.state);
  if (gap) lines.push(`Gap now: ${behind.driver.code} is ${gap} behind ${ahead.driver.code}`);

  // Pace over the last laps both have a time for, without pit laps, which are slow for reasons
  // other than pace: the lap into the pits and the lap out of them.
  const pitAffected = new Set(
    [ahead, behind].flatMap((row) => pitLaps(row.state).flatMap((lap) => [lap, lap + 1])),
  );
  const aheadLaps = new Map(lapRecords(ahead.state).map((record) => [record.lap, record.ms]));
  const shared = lapRecords(behind.state)
    .filter((record) => record.ms !== null && aheadLaps.get(record.lap) != null && !pitAffected.has(record.lap))
    .slice(-COMPARED_LAPS);
  if (shared.length < 2) return lines.join("\n");

  const aheadAverage = shared.reduce((sum, record) => sum + aheadLaps.get(record.lap)!, 0) / shared.length;
  const behindAverage = shared.reduce((sum, record) => sum + record.ms!, 0) / shared.length;
  const difference = behindAverage - aheadAverage;
  const laps = lapList(shared.map((record) => record.lap));
  const averages = `average ${ahead.driver.code} ${formatLapTime(aheadAverage)}, ${behind.driver.code} ${formatLapTime(behindAverage)}`;
  lines.push(
    Math.abs(difference) < SAME_PACE_MS
      ? `Pace over ${laps} (pit laps left out): about the same (${averages}), so the gap is holding`
      : difference > 0
        ? `Pace over ${laps} (pit laps left out): ${ahead.driver.code} was ${formatSeconds(difference)} a lap faster (${averages}), so ${ahead.driver.code} is pulling away from ${behind.driver.code}`
        : `Pace over ${laps} (pit laps left out): ${behind.driver.code} was ${formatSeconds(-difference)} a lap faster (${averages}), so ${behind.driver.code} is catching ${ahead.driver.code}`,
  );

  // The latest lap on its own, as a pit stop inside those laps changes the pace that matters now.
  const last = shared.at(-1)!;
  const lastAhead = aheadLaps.get(last.lap)!;
  const quicker = last.ms! < lastAhead ? behind.driver.code : ahead.driver.code;
  lines.push(
    `Lap ${last.lap}: ${ahead.driver.code} ${formatLapTime(lastAhead)}, ${behind.driver.code} ${formatLapTime(last.ms!)}, ${quicker} ${formatSeconds(Math.abs(last.ms! - lastAhead))} faster`,
  );
  const stops = [ahead, behind].flatMap((row) =>
    pitLaps(row.state)
      .filter((lap) => lap >= shared[0]!.lap && lap < last.lap)
      .map((lap) => `${row.driver.code} pitted on lap ${lap}`),
  );
  if (stops.length > 0) lines.push(`${capitalise(listNames(stops))}, so lap ${last.lap} shows the pace after it.`);
  return lines.join("\n");
}

/** "laps 18-22", or "laps 14, 15, 18" when they aren't consecutive. */
function lapList(laps: number[]): string {
  const consecutive = laps.every((lap, index) => index === 0 || lap === laps[index - 1]! + 1);
  if (consecutive) return `laps ${laps[0]}-${laps.at(-1)}`;
  return `laps ${laps.join(", ")}`;
}

// ---------- Laps ----------

/** "P2 laps 1-5, P3 laps 6-16, P4 laps 17-23" */
function positionRuns(records: { lap: number; position: number | null }[]): string {
  const runs: { position: number | null; from: number; to: number }[] = [];
  for (const record of records) {
    const last = runs.at(-1);
    if (last && last.position === record.position && last.to === record.lap - 1) last.to = record.lap;
    else runs.push({ position: record.position, from: record.lap, to: record.lap });
  }
  return runs
    .map(({ position, from, to }) => `${position === null ? "P?" : `P${position}`} ${from === to ? `lap ${from}` : `laps ${from}-${to}`}`)
    .join(", ");
}

/**
 * One driver's laps for the `get_laps` tool: a summary of the whole race (stints, positions, best
 * lap), then a table of the laps asked for, the last 10 without a range.
 */
export function lapTable(
  session: SessionDetails,
  state: SessionState,
  driver: Driver,
  fromLap?: number,
  toLap?: number,
): string {
  const driverState = state.drivers[driver.number];
  if (!driverState) return `No timing data for ${driver.code}.`;
  const records = lapRecords(driverState);
  if (records.length === 0) return `${driver.code} has no lap times yet.`;

  const last = records.at(-1)!.lap;
  let from = fromLap ?? (toLap !== undefined ? toLap - DEFAULT_LAPS + 1 : last - DEFAULT_LAPS + 1);
  let to = toLap ?? (fromLap !== undefined ? fromLap + DEFAULT_LAPS - 1 : last);
  if (from > to) [from, to] = [to, from];
  from = Math.max(from, 1);
  to = Math.min(to, last);
  if (from > last) return `${driver.code} has completed only ${plural(last, "lap")}.`;
  if (from > to) return `There are no such laps; ${driver.code} has completed laps 1-${last}.`;

  const pits = new Set(pitLaps(driverState));
  const shown = records.filter((record) => record.lap >= from && record.lap <= to);
  const bestLap = bestLapNumber(driverState);
  return [
    `${shortName(driver)}, laps ${from}-${to} of ${plural(last, "completed lap")}`,
    `Stints: ${stintsText(driverState)}`,
    `Position at the end of each lap: ${positionRuns(records)}`,
    driverState.bestLapMs !== null &&
      `Best lap: ${formatLapTime(driverState.bestLapMs)}${bestLap === null ? "" : ` on lap ${bestLap}`}`,
    "lap,position,time",
    ...shown.map((record) =>
      [
        record.lap,
        record.position ?? "?",
        record.ms === null ? "no time" : formatLapTime(record.ms),
        pits.has(record.lap) && "pit stop",
      ]
        .filter((part) => part !== false)
        .join(","),
    ),
  ]
    .filter(Boolean)
    .join("\n");
}

// ---------- Events ----------

/**
 * "virtual safety car lap 18 (that lap: MARSHALS ON TRACK AT TURN 17)", with what race control
 * said about the track and who dropped out in the lap it came out, which is usually why.
 */
function neutralisationText(
  period: Neutralisation,
  messages: RaceControlMessage[],
  rows: Row[],
  finished: boolean,
): string {
  const laps =
    period.to === null
      ? `from lap ${period.from}, ${finished ? "to the finish" : "still on"}`
      : period.to === period.from
        ? `lap ${period.from}`
        : `laps ${period.from}-${period.to}`;
  const hazards = messages
    .filter((message) => message.lap === period.from && TRACK_HAZARD.test(message.message) && !isSafetyCar(message))
    .map((message) => formatMessage(message).replace(/^Lap \d+: /, ""));
  const out = rows
    .filter((row) => isOut(row.state) && row.state.laps + 1 === period.from)
    .map((row) => `${row.driver.code} ${outReason(row.state)}`);
  const around = [...out, ...hazards];
  return `${period.kind} ${laps}${around.length > 0 ? ` (that lap: ${around.join(", ")})` : ""}`;
}

/** Where a driver was at the end of `lap`; at the start, their grid slot. */
function positionAfter(state: DriverState, lap: number): number | null {
  if (lap <= 0) return state.grid;
  return state.lapHistory[String(lap)]?.position ?? null;
}

/**
 * What happened between two laps (the whole race without a range), for the `get_events` tool:
 * the biggest position changes, pit stops, retirements and race control messages, optionally only
 * those about one driver.
 */
export function raceEvents(
  session: SessionDetails,
  state: SessionState,
  fromLap?: number,
  toLap?: number,
  driver?: Driver,
): string {
  const wholeRace = fromLap === undefined && toLap === undefined;
  let from = fromLap ?? 1;
  let to = toLap ?? state.lap;
  if (from > to) [from, to] = [to, from];
  from = Math.max(from, 1);
  if (from > state.lap) return `Lap ${from} hasn't been reached yet; the race is on lap ${state.lap}.`;
  to = Math.min(to, state.lap);

  const range = wholeRace ? "the whole race so far" : from === to ? `lap ${from}` : `laps ${from}-${to}`;
  const rows = runningOrder(session, state).filter((row) => !driver || row.driver.number === driver.number);
  const lines = [`What happened ${driver ? `to ${driver.code} ` : ""}in ${range} (the race is on ${lapOf(state)}):`];

  // Positions from before the range to its end, or to now when it runs to the current lap.
  const changes = rows
    .flatMap((row) => {
      const before = positionAfter(row.state, from - 1);
      const after = to >= state.lap ? row.state.position : positionAfter(row.state, to);
      // A car out of the race keeps its last position, which isn't a place it lost.
      const outNow = isOut(row.state) && to >= state.lap;
      if (before === null || after === null || before === after || outNow) return [];
      return [{ row, before, after, change: before - after }];
    })
    .sort((a, b) => Math.abs(b.change) - Math.abs(a.change) || b.change - a.change);
  const since = from === 1 ? "the start" : `the end of lap ${from - 1}`;
  lines.push(
    changes.length > 0
      ? `Position changes since ${since}: ${changes
          .slice(0, POSITION_CHANGES_LIMIT)
          .map(({ row, before, after, change }) => `${row.driver.code} P${before} to P${after} (${change > 0 ? "up" : "down"} ${Math.abs(change)})`)
          .join(", ")}`
      : `Position changes since ${since}: none`,
  );

  // Pit stops by lap.
  const stopsByLap = new Map<number, string[]>();
  for (const row of rows) {
    for (const lap of pitLaps(row.state)) {
      if (lap >= from && lap <= to) stopsByLap.set(lap, [...(stopsByLap.get(lap) ?? []), row.driver.code]);
    }
  }
  const stops = [...stopsByLap.entries()].sort(([a], [b]) => a - b);
  lines.push(
    stops.length > 0
      ? `Pit stops: ${stops.map(([lap, codes]) => `lap ${lap} ${codes.join(", ")}`).join("; ")}`
      : "Pit stops: none",
  );

  const out = rows.filter((row) => isOut(row.state) && row.state.laps + 1 >= from && row.state.laps + 1 <= to);
  if (out.length > 0) lines.push(`Out of the race: ${out.map((row) => `${row.driver.code} ${outReason(row.state)}`).join(", ")}`);

  const all = raceControl(state);
  const periods = neutralisations(all).filter((period) => period.from <= to && (period.to ?? state.lap) >= from);
  lines.push(
    periods.length > 0
      ? `Safety cars and red flags: ${periods.map((period) => neutralisationText(period, all, rows, isFinished(state))).join("; ")}`
      : "Safety cars and red flags: none",
  );

  const messages = all.filter(
    (message) =>
      (message.lap === null ? wholeRace : message.lap >= from && message.lap <= to) &&
      (!driver || isAbout(message, driver)) &&
      !isSafetyCar(message),
  );
  const hint = "; ask for fewer laps to see them";
  const incidents = stewardsCases(messages.filter(isStewards));
  const shownIncidents = incidents.slice(-STEWARDS_LIMIT);
  lines.push(
    incidents.length > 0 ? "Incidents and penalties, one per line:" : "Incidents and penalties: none",
    ...shownIncidents,
  );
  if (incidents.length > shownIncidents.length) {
    lines.push(`(${plural(incidents.length - shownIncidents.length, "older one")} left out${hint})`);
  }
  const routine = driver ? messages.filter(isBlueFlag) : messages.filter(isRoutine);
  const other = messages.filter((message) => !isStewards(message) && !routine.includes(message));
  if (other.length > 0) lines.push("Other race control messages:", ...latest(other, OTHER_MESSAGES_LIMIT, hint));
  if (routine.length > 0) {
    const kinds = driver ? "blue flag" : "blue flag, sector flag and deleted lap time";
    lines.push(`(${plural(routine.length, `${kinds} message`)} left out)`);
  }
  return lines.join("\n");
}
