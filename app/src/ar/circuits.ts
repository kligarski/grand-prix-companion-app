import type { Circuit, Point, Round } from "@/api/protocol";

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

/**
 * A short fingerprint of everything a circuit's model is built from. It changes when the server's
 * data for the circuit does, which is how a picture kept from an earlier visit is known to be stale.
 */
export function circuitFingerprint(circuit: Pick<Circuit, "outline" | "rotation"> & { heights?: number[] }): string {
  // FNV-1a over the numbers, kept to 32 bits.
  let hash = 0x811c9dc5;
  const add = (value: number) => {
    hash = Math.imul(hash ^ (Math.round(value) | 0), 0x01000193) >>> 0;
  };
  add(circuit.rotation);
  for (const [x, y] of circuit.outline) {
    add(x);
    add(y);
  }
  for (const height of circuit.heights ?? []) add(height);
  return hash.toString(16).padStart(8, "0");
}
