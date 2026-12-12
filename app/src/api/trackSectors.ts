import { nearestIndex } from "../ar/trackShape.ts";

import type { Circuit } from "./protocol";

export type TrackSectors = {
  count: number;
  placeOf: (marshalSectors: readonly number[]) => { turns: string; sectors: string } | null;
};

type Mark = { number: number; index: number };

const numberAt = (marks: readonly Mark[], index: number) =>
  (marks.findLast((mark) => mark.index <= index) ?? marks[marks.length - 1]).number;

export function formatRange(name: string, numbers: readonly number[]): string {
  const first = numbers[0];
  const last = numbers[numbers.length - 1];
  return first === last ? `${name} ${first}` : `${name}s ${first}–${last}`;
}

export function inLapOrder(sectors: readonly number[], count: number | undefined): number[] {
  const sorted = [...sectors].sort((a, b) => a - b);
  if (sorted[0] !== 1 || sorted[sorted.length - 1] !== count) return sorted;
  const start = sorted.findIndex((sector, index) => index > 0 && sector - sorted[index - 1] > 1);
  return start === -1 ? sorted : [...sorted.slice(start), ...sorted.slice(0, start)];
}

export function toTrackSectors({
  outline,
  corners,
  marshalSectors,
  sectorEnds,
}: Pick<Circuit, "outline" | "corners" | "marshalSectors" | "sectorEnds">): TrackSectors | null {
  if (corners.length === 0 || marshalSectors.length === 0) return null;

  const locate = (points: readonly { number: number; x: number; y: number }[]): Mark[] =>
    points
      .map(({ number, x, y }) => ({ number, index: nearestIndex(outline, x, y) }))
      .sort((a, b) => a.index - b.index);
  const turns = locate(corners);
  const marshals = locate(marshalSectors);
  const timing = locate(sectorEnds.map(([x, y], i) => ({ number: ((i + 1) % sectorEnds.length) + 1, x, y })));

  return {
    count: marshals.length,
    placeOf: (numbers) => {
      const sectors = inLapOrder(numbers, marshals.length);
      const start = marshals.find(({ number }) => number === sectors[0]);
      if (!start) return null;
      const inside = sectors.flatMap((sector) => turns.filter((turn) => numberAt(marshals, turn.index) === sector));
      const places = inside.length > 0 ? inside : [start];
      return {
        turns: inside.length > 0 ? formatRange("Turn", inside.map((turn) => turn.number)) : `after Turn ${numberAt(turns, start.index)}`,
        sectors: formatRange("Sector", places.map((place) => numberAt(timing, place.index))),
      };
    },
  };
}
