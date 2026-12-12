import type { TyreCompound } from "@/components/ui";

import type { SessionDetails, TrackStatus } from "./protocol";
import { toTimingEntries } from "./timing.ts";
import type { LiveSession } from "./useLiveSession";

/** The track status, or "chequered" once the race is over. */
export type RaceFlag = TrackStatus | "chequered";

export type RaceSummaryRow = {
  position: number;
  code: string;
  /** "#RRGGBB" */
  teamColor: string;
  /** Interval to the car ahead, as in the timing list: "LEADER", "+0.950", "+1L". */
  interval: string;
  /** null until the feed knows the compound. */
  tyre: TyreCompound | null;
};

/**
 * The race at a glance, for the iOS live activity and the Android live update. Plain JSON with null, not
 * undefined: the native side decodes it as JSON.
 */
export type RaceSummary = {
  meeting: string;
  lap: number;
  totalLaps: number;
  flag: RaceFlag;
  /** "SC", "VSC ending", "Chequered flag", ...; null while green. Short enough for one line next to the lap. */
  flagLabel: string | null;
  /** "SC", "FIN", ...; null while green. For the Dynamic Island and the status bar chip. */
  flagShort: string | null;
  /** The favourite, or the leader without one. `position` is "P5", or "DNF" once out. */
  driver: { code: string; position: string };
  /**
   * Three running cars: the followed driver with the cars directly ahead and behind, shifted to stay
   * three at the front and back. The top three when the favourite is out.
   */
  rows: RaceSummaryRow[];
};

const ROW_COUNT = 3;

/** Banner text next to the lap: shorter than TRACK_STATUS_LABELS. */
const FLAG_LABELS: Record<RaceFlag, string | null> = {
  green: null,
  yellow: "Yellow flag",
  sc: "SC",
  vsc: "VSC",
  vscEnding: "VSC ending",
  red: "Red flag",
  chequered: "Chequered flag",
};

const SHORT_FLAG_LABELS: Record<RaceFlag, string | null> = {
  green: null,
  yellow: "YEL",
  sc: "SC",
  vsc: "VSC",
  vscEnding: "VSC",
  red: "RED",
  chequered: "FIN",
};

/** The summary following the favourite, or the leader without one; null before anyone has a position. */
export function toRaceSummary(
  session: SessionDetails,
  live: LiveSession,
  favouriteCode: string | null,
): RaceSummary | null {
  const entries = toTimingEntries(session, live);
  const running = entries.filter((entry) => !entry.retired);
  const followed = entries.find((entry) => entry.code === favouriteCode) ?? running[0];
  if (!followed) return null;

  // Start one car ahead of the followed driver, clamped so the ROW_COUNT rows stay within the running cars.
  // indexOf is -1 when the favourite is out, which starts the rows at the front.
  const followedIndex = running.indexOf(followed);
  const firstRow = Math.max(0, Math.min(followedIndex - 1, running.length - ROW_COUNT));
  const { lap, totalLaps, trackStatus, sessionStatus } = live.state;
  const flag = sessionStatus === "finished" || sessionStatus === "finalised" ? "chequered" : trackStatus;

  return {
    meeting: session.meeting,
    lap,
    totalLaps,
    flag,
    flagLabel: FLAG_LABELS[flag],
    flagShort: SHORT_FLAG_LABELS[flag],
    driver: { code: followed.code, position: followed.retired ? "DNF" : `P${followed.position}` },
    rows: running.slice(firstRow, firstRow + ROW_COUNT).map((entry) => ({
      position: entry.position,
      code: entry.code,
      teamColor: entry.teamColor,
      interval: entry.value,
      tyre: entry.tyre ?? null,
    })),
  };
}
