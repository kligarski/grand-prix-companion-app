import type { DriverState, SessionDetails, SessionState } from "./protocol";
import { isOut, isOver, TRACK_STATUS_LABELS } from "./timing.ts";
import type { LiveSession } from "./useLiveSession";

export type RaceAlertKind = "flags" | "favourite" | "result";

export type RaceAlert = { kind: RaceAlertKind; title: string; body: string };

/** The winner, and the favourite's place or that they're out: "Antonelli wins · Hamilton P4". */
function resultBody(session: SessionDetails, state: SessionState, favouriteCode: string | null): string {
  const winnerNumber = Object.keys(state.drivers).find((number) => state.drivers[number].position === 1);
  const winner = session.drivers.find((driver) => driver.number === winnerNumber);
  const parts = winner ? [`${winner.lastName} wins`] : [];
  const favourite = session.drivers.find((driver) => driver.code === favouriteCode);
  const driver = favourite && state.drivers[favourite.number];
  if (favourite && driver) {
    if (isOut(driver)) parts.push(`${favourite.lastName} out`);
    else if (driver.position) parts.push(`${favourite.lastName} P${driver.position}`);
  }
  return parts.join(" · ");
}

/**
 * The title for the favourite's most important change (out, then pit entry, then position at the line),
 * or null.
 */
function favouriteAlertTitle(name: string, was: DriverState, now: DriverState): string | null {
  if (isOut(now)) return isOut(was) ? null : `${name} is out`;
  if (!was.inPit && now.inPit) return was.position ? `${name} pits from P${was.position}` : `${name} pits`;
  // Positions change all the time during a lap; only the one at the line counts. lapHistory is keyed by lap
  // number and has no lap 0 (grid), so finishing lap 1 alerts nothing.
  if (now.laps === was.laps) return null;
  const before = was.lapHistory[was.laps]?.position;
  const after = now.lapHistory[now.laps]?.position;
  if (!before || !after || before === after) return null;
  return `${name} ${after < before ? "up" : "down"} to P${after}`;
}

/**
 * Alerts for what changed from previous to next. None when next is a new snapshot (a reconnect or replay
 * jump, not a live change) or before the race starts.
 */
export function raceAlerts(
  previous: LiveSession,
  next: LiveSession,
  session: SessionDetails,
  favouriteCode: string | null,
): RaceAlert[] {
  if (previous.snapshot !== next.snapshot) return [];
  const was = previous.state;
  const now = next.state;

  if (isOver(now)) {
    if (isOver(was)) return [];
    return [{ kind: "result", title: "Chequered flag", body: resultBody(session, now, favouriteCode) }];
  }
  if (now.sessionStatus !== "started") return [];

  const body = `${session.meeting} · Lap ${now.lap}/${now.totalLaps}`;
  const alerts: RaceAlert[] = [];
  if (now.trackStatus !== was.trackStatus) {
    alerts.push({ kind: "flags", title: TRACK_STATUS_LABELS[now.trackStatus] ?? "Green flag", body });
  }

  const favourite = session.drivers.find((driver) => driver.code === favouriteCode);
  const wasDriver = favourite && was.drivers[favourite.number];
  const nowDriver = favourite && now.drivers[favourite.number];
  if (favourite && wasDriver && nowDriver) {
    const title = favouriteAlertTitle(favourite.lastName, wasDriver, nowDriver);
    if (title) alerts.push({ kind: "favourite", title, body });
  }
  return alerts;
}
