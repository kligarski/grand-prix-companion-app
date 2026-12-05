import type { Point, Round } from "@/api/protocol";

/**
 * The id the server files a round's circuit under: its locality in lower case with dashes, e.g.
 * "São Paulo" -> "sao-paulo", "Spa" -> "spa".
 */
export function circuitId(round: Pick<Round, "locality">): string {
  return round.locality
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

/** The outline's coordinates are in 1/10 m. */
const UNITS_PER_KM = 10_000;

/** The length of a lap in km: around the outline and back to its first point. */
export function trackLengthKm(outline: Point[]): number {
  let length = 0;
  outline.forEach(([x, y], i) => {
    const [nextX, nextY] = outline[(i + 1) % outline.length]!;
    length += Math.hypot(nextX - x, nextY - y);
  });
  return length / UNITS_PER_KM;
}
