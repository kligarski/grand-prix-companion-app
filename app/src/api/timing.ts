import type {
  DriverTableEntry,
  MiniSectorStatus,
  SectorSplit,
  TimingDetailsData,
  TimingStat,
  TyreCompound,
} from "@/components/ui";

import type { DriverState, Gap, MiniSector, SessionDetails } from "./protocol";
import type { LiveSession } from "./useLiveSession";

export type TimingEntry = DriverTableEntry & { tyreLaps?: number; details: TimingDetailsData };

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

function isOut(driver: DriverState): boolean {
  return driver.retired || driver.stopped;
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

function toSectorSplits(driver: DriverState, previousBests: readonly (number | null)[]): SectorSplit[] {
  const running = !driver.inPit && !isOut(driver);
  const current = running ? [0, 1, 2].find((index) => driver.sectors[index]?.ms == null) : undefined;

  return [0, 1, 2].map((index): SectorSplit => {
    const name = `S${index + 1}`;
    const ms = driver.sectors[index]?.ms;
    if (ms == null) return { label: `${name} —`, status: index === current ? "inProgress" : "none" };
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
): TimingDetailsData {
  return { sectors: toSectorSplits(driver, previousBests), stats: toTimingStats(driver) };
}

/** The timing list: drivers with a position, in running order, with their interval and tyre. */
export function toTimingEntries(session: SessionDetails | null, live: LiveSession | null): TimingEntry[] {
  return (session?.drivers ?? [])
    .flatMap((driver) => {
      const driverState = live?.state.drivers[driver.number];
      if (!driverState?.position) return [];
      const retired = isOut(driverState);
      const compound = driverState.tyre?.compound;
      return {
        position: driverState.position,
        code: driver.code,
        name: driver.lastName,
        teamColor: `#${driver.teamColour}`,
        value: retired ? "DNF" : formatInterval(driverState.interval, driverState.position),
        tyre: !retired && compound && compound !== "UNKNOWN" ? (compound as TyreCompound) : undefined,
        tyreLaps: retired ? undefined : driverState.tyre?.ageLaps,
        miniSectors: retired
          ? undefined
          : driverState.miniSectors.map((status) => MINI_SECTOR_STATUSES[status] ?? "none"),
        retired,
        details: toTimingDetails(driverState, live?.previousBestSectorsMs[driver.number]),
      };
    })
    .sort((a, b) => a.position - b.position);
}
