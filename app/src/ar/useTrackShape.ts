import { useEffect, useState } from "react";

import type { Circuit } from "@/api/protocol";
import { getJson } from "@/api/server";

import { buildTrackShape, type TrackShape } from "./trackShape";

type Track = { circuit: Circuit; shape: TrackShape };

/**
 * Tracks fetched and built since the app started, by circuit id. A screen that shows a track again,
 * or a list card scrolled back into view, gets it at once instead of fetching and building it again.
 */
const loaded = new Map<string, Track>();

/**
 * A circuit and the model built from it, fetched once per circuit id. `failed` stays set while a
 * retry is loading.
 */
export function useTrackShape(circuitId: string | undefined) {
  const [track, setTrack] = useState<Track | null>(null);
  const [failed, setFailed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!circuitId || loaded.has(circuitId)) return;
    const controller = new AbortController();
    getJson<Circuit>(`/circuits/${circuitId}`, controller.signal)
      // Building is inside the chain, so a circuit the model can't be built from is an error too.
      .then((circuit) => {
        const built = { circuit, shape: buildTrackShape(circuit) };
        loaded.set(circuitId, built);
        if (controller.signal.aborted) return;
        setTrack(built);
        setFailed(false);
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [circuitId, attempt]);

  const retry = () => {
    setLoading(true);
    setAttempt((current) => current + 1);
  };

  const kept = circuitId ? loaded.get(circuitId) : undefined;
  const shown = kept ?? track;
  return {
    circuit: shown?.circuit ?? null,
    shape: shown?.shape ?? null,
    failed: !kept && failed,
    loading: !kept && loading,
    retry,
  };
}
