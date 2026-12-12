import { useEffect, useSyncExternalStore } from "react";

import type { Circuit } from "@/api/protocol";
import { getJson } from "@/api/server";

import { buildTrackShape, type TrackShape } from "./trackShape";

type Track = { circuit: Circuit; shape: TrackShape };
type TrackState = { track: Track | null; failed: boolean; loading: boolean };

const INITIAL: TrackState = { track: null, failed: false, loading: true };

/**
 * Tracks fetched and built since the app started, by circuit id. A screen that shows a track again,
 * or a list card scrolled back into view, gets it at once instead of fetching and building it again.
 */
const states = new Map<string, TrackState>();
const listeners = new Set<() => void>();

function update(circuitId: string, state: TrackState) {
  states.set(circuitId, state);
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function load(circuitId: string) {
  const current = states.get(circuitId);
  if (current?.track || current?.loading) return;
  update(circuitId, { track: null, failed: current?.failed ?? false, loading: true });
  getJson<Circuit>(`/circuits/${circuitId}`)
    // Building is inside the chain, so a circuit the model can't be built from is an error too.
    .then((circuit) => ({ circuit, shape: buildTrackShape(circuit) }))
    .then(
      (track) => update(circuitId, { track, failed: false, loading: false }),
      () => update(circuitId, { track: null, failed: true, loading: false }),
    );
}

/**
 * A circuit and the model built from it, fetched once per circuit id. `failed` stays set while a
 * retry is loading.
 */
export function useTrackShape(circuitId: string | undefined) {
  const { track, failed, loading } = useSyncExternalStore(
    subscribe,
    () => (circuitId && states.get(circuitId)) || INITIAL,
  );

  useEffect(() => {
    if (circuitId) load(circuitId);
  }, [circuitId]);

  const retry = () => {
    if (circuitId) load(circuitId);
  };

  return { circuit: track?.circuit ?? null, shape: track?.shape ?? null, failed, loading, retry };
}
