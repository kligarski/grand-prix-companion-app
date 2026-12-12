import type { RaceControlKind, RaceControlRowProps } from "@/components/ui";

import type { RaceControlMessage } from "./protocol";
import { formatRange, inLapOrder, type TrackSectors } from "./trackSectors.ts";

export type RaceControlEntry = RaceControlRowProps & { id: string; yellowAt?: string };

type Parsed = Pick<RaceControlEntry, "kind" | "title" | "note" | "yellowAt">;

type Yellow = { sectors: Map<number, boolean>; double: boolean; cleared: RaceControlMessage | null };

type Row = { id: string; message: RaceControlMessage; yellow?: Yellow };

export const RACE_CONTROL_FILTERS = ["All", "Flags", "Incidents", "Penalties"] as const;

export type RaceControlFilter = (typeof RACE_CONTROL_FILTERS)[number];

const FILTER_KINDS: Record<Exclude<RaceControlFilter, "All">, readonly RaceControlKind[]> = {
  Flags: ["safetyCar", "virtualSafetyCar", "yellow", "red", "green", "chequered", "warning"],
  Incidents: ["incident", "investigation", "noAction"],
  Penalties: ["penalty", "deleted"],
};

const YELLOW_REOPEN_MS = 30_000;

const CAR = /(\d+) \(([A-Z]{3})\)/g;
const REWORDED: readonly [RegExp, string][] = [
  [/\bVSC\b/, "VIRTUAL SAFETY CAR"],
  [/LEAVING THE TRACK AND GAINING AN? (?:LASTING )?ADVANTAGE/, "GAINING AN ADVANTAGE OFF TRACK"],
  [/FORCING ANOTHER DRIVER OFF THE TRACK/, "FORCING A DRIVER OFF THE TRACK"],
  [/RECOVERY VEHICLE ON TRACK AT/, "RECOVERY VEHICLE AT"],
  [/(\d+) SECONDS?\b/, "$1 S"],
];

function toSentence(text: string): string {
  const lowerCase = text
    .replace(/\bCARS? (?=\d+ \([A-Z]{3}\))/g, "")
    .replace(CAR, "#$1 $2")
    .toLowerCase()
    .replace(/#\d+ [a-z]{3}\b|\b(?:fia|f1)\b/g, (match) => match.toUpperCase())
    .replace(/\b(?:turn|lap) (?=\d)/g, (match) => match[0].toUpperCase() + match.slice(1));
  return lowerCase.charAt(0).toUpperCase() + lowerCase.slice(1);
}

function carsIn(text: string): string {
  return [...text.matchAll(CAR)].map(([, number, code]) => `#${number} ${code}`).join(", ");
}

function toNote(...parts: (string | undefined)[]): string | undefined {
  return parts.flatMap((part) => (part ? toSentence(part) : [])).join(" · ") || undefined;
}

function parseIncident(subject: string, reason: string): Parsed | null {
  const cars = carsIn(subject);
  if (!cars || !/\bINCIDENT\b/.test(subject)) return null;
  const turn = subject.match(/\bTURN \d+/)?.[0];
  const note = toNote(turn, reason);

  if (/NO FURTHER (?:ACTION|INVESTIGATION)/.test(subject)) return { kind: "noAction", title: `${cars}: no action`, note };
  const investigated = subject.match(/UNDER INVESTIGATION|INVESTIGATED (AFTER THE \w+)/);
  if (investigated) {
    return { kind: "investigation", title: `${cars} investigated`, note: toNote(investigated[1], turn, reason) };
  }
  return /\bNOTED\b/.test(subject) ? { kind: "incident", title: `Incident: ${cars}`, note } : null;
}

function parsePenalty(text: string): Parsed | null {
  const match = text.match(/^(PENALTY SERVED - )?([^:]+ PENALTY) FOR (CARS? .+?)(?: - (.+))?$/);
  if (!match) return null;
  const [, served, penalty, subject, reason] = match;
  const cars = carsIn(subject);
  if (!cars) return null;
  return served
    ? { kind: "penalty", title: `${cars}: penalty served`, note: toNote(penalty) }
    : { kind: "penalty", title: `${cars}: ${penalty.toLowerCase()}`, note: toNote(reason) };
}

function parseDeletedTime(text: string): Parsed | null {
  const match = text.match(
    /^(CAR .+?) (?:LAP )?TIME [\d:.]+ DELETED(?: - (.+?))?(?: AT (TURN \d+))?(?: (LAP \d+))?(?: [\d:]+)?$/,
  );
  if (!match) return null;
  const [, subject, reason, turn, lap] = match;
  return { kind: "deleted", title: `${carsIn(subject)}: lap time deleted`, note: toNote(reason, turn, lap) };
}

const FLAG_KINDS: Record<string, RaceControlKind> = {
  GREEN: "green",
  CLEAR: "green",
  YELLOW: "yellow",
  "DOUBLE YELLOW": "yellow",
  RED: "red",
  CHEQUERED: "chequered",
};

function kindOf(text: string, flag: string | undefined): RaceControlKind {
  if (/^RED FLAG/.test(text)) return "red";
  if (/^RACE START\b/.test(text)) return "green";
  if (/^OVERTAKE (?:ENABLED|DISABLED)/.test(text)) return "overtake";
  return (flag && FLAG_KINDS[flag]) || "other";
}

function parseMessage({ message, category, flag, scope }: RaceControlMessage): Parsed {
  const text = REWORDED.reduce(
    (reworded, [from, to]) => reworded.replace(from, to),
    message
      .trim()
      .replace(/^FIA STEWARDS: /, "")
      .replace(/ \(\d{1,2}:\d{2}:\d{2}\)$/, ""),
  );
  if (category === "SafetyCar") {
    return { kind: text.includes("VIRTUAL") ? "virtualSafetyCar" : "safetyCar", title: toSentence(text) };
  }

  const [, head, rest = ""] = text.match(/^(.+?)(?:(?: - |: )(.+))?$/s) ?? [text, text];
  if (flag && scope === "Driver" && carsIn(head)) {
    return { kind: "warning", title: `${carsIn(head)}: ${flag.toLowerCase()} flag`, note: toNote(rest) };
  }
  const reason = rest.replaceAll(" - ", ", ");
  return (
    parsePenalty(text) ??
    parseDeletedTime(text) ??
    parseIncident(head, reason) ?? {
      kind: kindOf(text, flag),
      title: toSentence(head),
      note: toNote(reason),
    }
  );
}

function areNeighbours(a: number, b: number, count: number | undefined): boolean {
  const distance = Math.abs(a - b);
  return distance <= 1 || distance + 1 === count;
}

function clearYellow(yellow: Yellow, message: RaceControlMessage) {
  if (yellow.cleared) return;
  for (const sector of yellow.sectors.keys()) {
    if (message.sector === undefined || message.sector === sector) yellow.sectors.set(sector, false);
  }
  if (![...yellow.sectors.values()].includes(true)) yellow.cleared = message;
}

function joinYellow(rows: Row[], id: string, message: RaceControlMessage, sector: number, count?: number): Row[] {
  const joined = rows.filter(({ yellow }) => {
    if (!yellow) return false;
    const recent = !yellow.cleared || message.t - yellow.cleared.t <= YELLOW_REOPEN_MS;
    return recent && [...yellow.sectors.keys()].some((other) => areNeighbours(other, sector, count));
  });
  const yellow: Yellow = {
    sectors: new Map(joined.flatMap((row) => [...(row.yellow?.sectors ?? [])])).set(sector, true),
    double: message.flag === "DOUBLE YELLOW" || joined.some((row) => row.yellow?.double),
    cleared: null,
  };
  return [...rows.filter((row) => !joined.includes(row)), { id: joined[0]?.id ?? id, message, yellow }];
}

function toRows(messages: [string, RaceControlMessage][], count: number | undefined): Row[] {
  let rows: Row[] = [];
  for (const [id, message] of messages) {
    const { flag, scope, sector } = message;
    if (flag === "BLUE") continue;
    if (flag === "CLEAR") {
      rows.forEach(({ yellow }) => yellow && clearYellow(yellow, message));
      if (scope === "Sector") continue;
    }
    if (sector !== undefined && (flag === "YELLOW" || flag === "DOUBLE YELLOW")) {
      rows = joinYellow(rows, id, message, sector, count);
    } else {
      rows.push({ id, message });
    }
  }
  return rows;
}

function describeYellow({ sectors, double, cleared }: Yellow, lap: number | null, track: TrackSectors | null): Parsed {
  const numbers = [...sectors.keys()];
  const place = track?.placeOf(numbers);
  const flag = double ? "Double yellow" : "Yellow flag";
  const where = place?.sectors ?? formatRange("Marshal sector", inLapOrder(numbers, track?.count));
  const clearedOn = cleared?.lap === lap ? "cleared" : `cleared on lap ${cleared?.lap}`;
  return {
    kind: "yellow",
    title: place ? `${flag}, ${place.turns}` : flag,
    note: cleared ? `${where} · ${clearedOn}` : where,
    yellowAt: cleared ? undefined : place?.turns,
  };
}

export function toRaceControlEntries(
  raceControl: Record<string, RaceControlMessage>,
  raceStartT: number,
  track: TrackSectors | null = null,
): RaceControlEntry[] {
  const messages = Object.entries(raceControl).filter(([, message]) => message.t >= raceStartT);
  return toRows(messages, track?.count)
    .map(({ id, message, yellow }) => ({
      id,
      lap: message.lap,
      ...(yellow ? describeYellow(yellow, message.lap, track) : parseMessage(message)),
    }))
    .reverse();
}

export function filterRaceControl(entries: readonly RaceControlEntry[], filter: RaceControlFilter): RaceControlEntry[] {
  return filter === "All" ? [...entries] : entries.filter((entry) => FILTER_KINDS[filter].includes(entry.kind));
}
