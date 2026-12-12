import type {
  DriverTableEntry,
  MiniSectorStatus,
  SectorSplit,
  TimingDetailsData,
  TimingStat,
  TyreCompound,
} from "@/components/ui";

import type { Driver, DriverState, Gap, MiniSector, SessionDetails, SessionState, TrackStatus } from "./protocol";
import type { LiveSession } from "./useLiveSession";

/** A timing-list row: unlike DriverTableEntry, always a numeric position and an interval (or "DNF") in value. */
export type TimingEntry = DriverTableEntry & {
  position: number;
  value: string;
  tyreLaps?: number;
  details: TimingDetailsData;
};

/** What to call each track status; null while green. */
export const TRACK_STATUS_LABELS: Record<TrackStatus, string | null> = {
  green: null,
  yellow: "Yellow flag",
  sc: "Safety car",
  vsc: "Virtual safety car",
  vscEnding: "Virtual safety car ending",
  red: "Red flag",
};

const MINI_SECTOR_STATUSES: Record<MiniSector, MiniSectorStatus> = {
  0: "none",
  1: "noImprovement",
  2: "personalBest",
  3: "sessionBest",
  4: "pitLane",
};

/** The interval to the car ahead: "LEADER", "+1.234", "+1L", or a dash when there's none. */
export function formatInterval(gap: Gap, position: number): string {
  if (position === 1) return "LEADER";
  if (!gap) return "–";
  if (gap.laps > 0) return `+${gap.laps}L`;
  return gap.ms === null ? "–" : `+${(gap.ms / 1000).toFixed(3)}`;
}

/** Retired, or stopped on track. */
export function isOut(driver: DriverState): boolean {
  return driver.retired || driver.stopped;
}

/** Past the chequered flag. */
export function isOver(state: SessionState): boolean {
  return state.sessionStatus === "finished" || state.sessionStatus === "finalised";
}

export function formatLapTime(ms: number): string {
  const minutes = Math.floor(ms / 60_000);
  const seconds = ((ms % 60_000) / 1000).toFixed(3);
  return minutes > 0 ? `${minutes}:${seconds.padStart(6, "0")}` : seconds;
}

function formatDelta(ms: number): string {
  return `${ms < 0 ? "−" : "+"}${(Math.abs(ms) / 1000).toFixed(3)}`;
}

function sectorDelta(ms: number, bestMs: number | null, previousBestMs: number | null): string | undefined {
  const reference = ms === bestMs ? previousBestMs : bestMs;
  return reference === null ? undefined : formatDelta(ms - reference);
}

function toSectorSplits(
  driver: DriverState,
  previousBests: readonly (number | null)[],
  sessionFinished: boolean,
): SectorSplit[] {
  // The sector after the last one with a time, S1 after S3. A sector keeps its time until the next
  // lap's S1 time clears S2 and S3, so a car that crossed the line drives S1 with all three timed.
  // Joined mid-lap, the sectors already driven have no time.
  const lastTimed = driver.sectors.findLastIndex((sector, index) => index < 3 && sector?.ms != null);
  // After the chequered flag, a car that has crossed the line has no next lap.
  const finished = sessionFinished && lastTimed === 2;
  const running = !driver.inPit && !isOut(driver) && !finished;
  const current = running ? (lastTimed + 1) % 3 : undefined;

  return [0, 1, 2].map((index): SectorSplit => {
    const name = `S${index + 1}`;
    // S1 in progress still has the last lap's time; S2 and S3 show the rest of that lap meanwhile.
    if (index === current) return { label: `${name} —`, status: "inProgress" };
    const ms = driver.sectors[index]?.ms;
    if (ms == null) return { label: `${name} —`, status: "none" };
    const status = driver.sectors[index]?.status ?? "none";
    return {
      label: `${name} ${formatLapTime(ms)}`,
      note: sectorDelta(ms, driver.bestSectorsMs[index] ?? null, previousBests[index] ?? null),
      status: status === "none" ? "noImprovement" : status,
    };
  });
}

function toTimingStats(driver: DriverState): TimingStat[] {
  return [
    driver.lastLapMs !== null && { value: formatLapTime(driver.lastLapMs), label: "Last lap" },
    driver.bestLapMs !== null && { value: formatLapTime(driver.bestLapMs), label: "Best lap" },
    driver.pitStopCount > 0 && {
      value: String(driver.pitStopCount),
      label: driver.pitStopCount === 1 ? "Pit stop" : "Pit stops",
    },
  ].filter((stat) => stat !== false);
}

export function toTimingDetails(
  driver: DriverState,
  previousBests: readonly (number | null)[] = [],
  sessionFinished = false,
): TimingDetailsData {
  return { sectors: toSectorSplits(driver, previousBests, sessionFinished), stats: toTimingStats(driver) };
}

type EntryInputs = [driver: Driver, previousBests: readonly (number | null)[] | undefined, finished: boolean];

const entryCache = new WeakMap<DriverState, { inputs: EntryInputs; entry: TimingEntry }>();

function toTimingEntry(driverState: DriverState, position: number, ...inputs: EntryInputs): TimingEntry {
  const cached = entryCache.get(driverState);
  if (cached && inputs.every((input, index) => input === cached.inputs[index])) return cached.entry;
  const [driver, previousBests, finished] = inputs;
  const retired = isOut(driverState);
  const compound = driverState.tyre?.compound;
  const entry = {
    position,
    code: driver.code,
    name: driver.lastName,
    teamColor: `#${driver.teamColour}`,
    value: retired ? "DNF" : formatInterval(driverState.interval, position),
    tyre: !retired && compound && compound !== "UNKNOWN" ? (compound as TyreCompound) : undefined,
    tyreLaps: retired ? undefined : driverState.tyre?.ageLaps,
    miniSectors: retired ? undefined : driverState.miniSectors.map((status) => MINI_SECTOR_STATUSES[status] ?? "none"),
    retired,
    details: toTimingDetails(driverState, previousBests, finished),
  };
  entryCache.set(driverState, { inputs, entry });
  return entry;
}

/** The timing list: drivers with a position, in running order, with their interval and tyre. */
export function toTimingEntries(session: SessionDetails | null, live: LiveSession | null): TimingEntry[] {
  const sessionStatus = live?.state.sessionStatus;
  const finished = sessionStatus === "finished" || sessionStatus === "finalised";
  return (session?.drivers ?? [])
    .flatMap((driver) => {
      const driverState = live?.state.drivers[driver.number];
      if (!driverState?.position) return [];
      const previousBests = live?.previousBestSectorsMs[driver.number];
      return toTimingEntry(driverState, driverState.position, driver, previousBests, finished);
    })
    .sort((a, b) => a.position - b.position);
}
