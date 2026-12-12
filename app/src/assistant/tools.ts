// The tools the assistant answers every question with. The model only picks a tool and its
// arguments: each one answers a question in a single call, with the sorting and arithmetic done in
// code. Kept free of the model runtime so they can be tested on their own. `execute` never throws:
// a small model reads the error text and can try again.

import type { Driver, SessionDetails, SessionState } from "@/api/protocol";
// The extension is spelled out so that `node --test` can load this file without a bundler.
import {
  compareDrivers,
  driverDetails,
  findDriver,
  findDrivers,
  lapTable,
  raceEvents,
  rankDrivers,
  RANKINGS,
  type Ranking,
} from "./raceFacts.ts";

export type AssistantTool = {
  name: string;
  description: string;
  parameters: { type: "object"; properties: Record<string, unknown>; required?: string[] };
  execute: (args: Record<string, unknown>) => string;
};

export type RaceData = { session: SessionDetails; state: SessionState };

const NO_RACE = "No race data yet. The race hasn't been loaded.";
const MAX_RANKED = 22;
/** A driver argument that means no driver in particular. */
const EVERYONE = /^\s*(all|any|none|everyone|null|all drivers)\s*$/i;

/** The first whole number in a value, so 12, "12" and "lap 12" all give 12. */
function toNumber(value: unknown): number | undefined {
  if (typeof value === "number" && Number.isFinite(value)) return Math.round(value);
  if (typeof value !== "string") return undefined;
  const match = value.match(/\d+/);
  return match ? Number(match[0]) : undefined;
}

/** The first of `keys` the model filled in. Models sometimes spell names their own way. */
function arg(args: Record<string, unknown>, ...keys: string[]): unknown {
  for (const key of keys) {
    const value = args?.[key];
    if (value !== undefined && value !== null && value !== "") return value;
  }
  return undefined;
}

/** The laps a call asks for. A single `lap` asks for that lap alone. */
function lapRange(args: Record<string, unknown>): { from?: number; to?: number } {
  const from = toNumber(arg(args, "from_lap", "fromLap", "from"));
  const to = toNumber(arg(args, "to_lap", "toLap", "to"));
  const lap = toNumber(arg(args, "lap"));
  if (from === undefined && to === undefined && lap !== undefined) return { from: lap, to: lap };
  return { from, to };
}

/** "oldest tyres", "Oldest-Tyres" and "oldest_tyres" are all `oldest_tyres`. */
function toRanking(value: unknown): Ranking | undefined {
  if (typeof value !== "string") return undefined;
  const wanted = value.trim().toLowerCase().replace(/[\s-]+/g, "_");
  return RANKINGS.find((ranking) => ranking === wanted);
}

/** On no match, `error` for the model to act on and `why`, the same in a few words. */
type Found = { driver: Driver } | { error: string; why: string };

/** The driver a tool argument names, or an error the model can act on. */
function driverArg(race: RaceData, value: unknown): Found {
  const drivers = race.session.drivers;
  const codes = drivers.map((driver) => driver.code).join(", ");
  if (typeof value !== "string" && typeof value !== "number") {
    return { error: `Say which driver, e.g. "${drivers[0]?.code ?? "VER"}". Drivers: ${codes}`, why: "No driver given" };
  }
  const matches = findDrivers(drivers, String(value));
  if (matches.length === 0) {
    const why = `No driver matches "${value}"`;
    return { error: `${why}. Drivers: ${codes}`, why };
  }
  if (matches.length > 1) {
    const names = matches.map((driver) => `${driver.code} (${driver.firstName} ${driver.lastName})`);
    const why = `"${value}" could be ${names.slice(0, -1).join(", ")} or ${names.at(-1)}`;
    return { error: `${why}. Ask with the code.`, why };
  }
  return { driver: matches[0]! };
}

const driverValue = (args: Record<string, unknown>) => arg(args, "driver", "code", "name", "number");
const otherValue = (args: Record<string, unknown>) => arg(args, "other", "second", "other_driver");

/** "VER", or the query as the model wrote it when it doesn't name one driver. */
function driverLabel(value: unknown, drivers: Driver[]): string {
  if (typeof value !== "string" && typeof value !== "number") return "a driver";
  return findDriver(drivers, String(value))?.code ?? String(value).trim();
}

function rangeLabel({ from, to }: { from?: number; to?: number }): string {
  if (from === undefined && to === undefined) return "";
  if (from === to) return ` lap ${from}`;
  if (to === undefined) return ` from lap ${from}`;
  if (from === undefined) return ` up to lap ${to}`;
  return ` laps ${from}–${to}`;
}

/**
 * What a tool call looked up, for the caption under an answer: "oldest tyres", "VER", "NOR vs
 * PIA", "VER laps 14–23", "events laps 19–23".
 */
export function describeToolCall(name: string, args: Record<string, unknown>, drivers: Driver[]): string {
  switch (name) {
    case "rank_drivers":
      return (toRanking(arg(args, "by", "sort_by", "order")) ?? "drivers").replace(/_/g, " ");
    case "get_driver":
      return driverLabel(driverValue(args), drivers);
    case "compare_drivers":
      return `${driverLabel(driverValue(args), drivers)} vs ${driverLabel(otherValue(args), drivers)}`;
    case "get_laps":
      return `${driverLabel(driverValue(args), drivers)}${rangeLabel(lapRange(args)) || " laps"}`;
    case "get_events": {
      const driver = driverValue(args);
      const everyone = driver === undefined || EVERYONE.test(String(driver));
      return `events${everyone ? "" : ` ${driverLabel(driver, drivers)}`}${rangeLabel(lapRange(args))}`;
    }
    default:
      return name;
  }
}

const DRIVER_PARAMETER = { type: "string", description: "Driver code, number or name, e.g. VER" };
const LAP_PARAMETERS = {
  from_lap: { type: "integer", description: "First lap, included. Leave out to start from lap 1" },
  to_lap: { type: "integer", description: "Last lap, included. Leave out to go up to now" },
};

export function createRaceTools(getRace: () => RaceData | null): AssistantTool[] {
  /** Runs `answer` with the race, or says there's none. */
  const withRace = (answer: (race: RaceData) => string): string => {
    const race = getRace();
    return race ? answer(race) : NO_RACE;
  };

  return [
    {
      name: "rank_drivers",
      description:
        "All drivers ranked by one thing, best first, with the value for each: running order with gaps, tyres and stops; closest gaps; oldest tyres; fastest lap; fastest last lap; places gained or lost since the start; most or fewest pit stops. For who is first, fastest, closest, oldest or most when no driver is named.",
      parameters: {
        type: "object",
        properties: {
          by: { type: "string", enum: [...RANKINGS], description: "What to rank by" },
          limit: { type: "integer", description: "How many drivers, default 5, up to 22" },
        },
        required: ["by"],
      },
      execute: (args) =>
        withRace((race) => {
          const by = toRanking(arg(args, "by", "sort_by", "order"));
          if (!by) return `Say what to rank by, one of: ${RANKINGS.join(", ")}`;
          const limit = Math.min(toNumber(arg(args, "limit", "count", "top")) ?? 5, MAX_RANKED);
          return rankDrivers(race.session, race.state, by, limit);
        }),
    },
    {
      name: "get_driver",
      description:
        "One driver the question names, now: position, start position, gaps to the leader and the cars around, tyres, stints, pit stops, lap times and race control about them.",
      parameters: { type: "object", properties: { driver: DRIVER_PARAMETER }, required: ["driver"] },
      execute: (args) =>
        withRace((race) => {
          const found = driverArg(race, driverValue(args));
          return "error" in found ? found.error : driverDetails(race.session, race.state, found.driver);
        }),
    },
    {
      name: "compare_drivers",
      description:
        "Two drivers the question names, side by side: positions, tyres, stops, the gap between them now, and their pace over the last 5 laps: who is catching whom.",
      parameters: {
        type: "object",
        properties: { driver: DRIVER_PARAMETER, other: DRIVER_PARAMETER },
        required: ["driver", "other"],
      },
      execute: (args) =>
        withRace((race) => {
          const first = driverArg(race, driverValue(args));
          if ("error" in first) return first.error;
          const second = driverArg(race, otherValue(args));
          if ("error" in second) return second.error;
          return compareDrivers(race.session, race.state, first.driver, second.driver);
        }),
    },
    {
      name: "get_laps",
      description:
        "One driver's laps: stints, position on every lap and best lap, then the position and time of each lap asked for (default: the last 10 laps).",
      parameters: {
        type: "object",
        properties: { driver: DRIVER_PARAMETER, ...LAP_PARAMETERS },
        required: ["driver"],
      },
      execute: (args) =>
        withRace((race) => {
          const found = driverArg(race, driverValue(args));
          if ("error" in found) return found.error;
          const { from, to } = lapRange(args);
          return lapTable(race.session, race.state, found.driver, from, to);
        }),
    },
    {
      name: "get_events",
      description:
        "What happened in the race: position changes, pit stops, retirements, and race control messages such as flags, safety cars, incidents, investigations and penalties. No lap times, gaps or tyres. Covers the whole race unless laps are given.",
      parameters: {
        type: "object",
        properties: {
          ...LAP_PARAMETERS,
          driver: { type: "string", description: "Only events about this driver (code, number or name). Leave out for all" },
        },
      },
      execute: (args) =>
        withRace((race) => {
          const value = driverValue(args);
          // Models fill the optional driver with "all", or with what the question is about ("VSC"),
          // when they mean nobody in particular: then it covers everyone, and says so.
          const found = value === undefined || EVERYONE.test(String(value)) ? null : driverArg(race, value);
          const driver = found && "driver" in found ? found.driver : undefined;
          const { from, to } = lapRange(args);
          const events = raceEvents(race.session, race.state, from, to, driver);
          return found && "error" in found ? `${found.why}, so these are everyone's events.\n${events}` : events;
        }),
    },
  ];
}
