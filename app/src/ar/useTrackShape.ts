import { useEffect, useState } from "react";

import type { Circuit } from "@/api/protocol";
import { getJson } from "@/api/server";

import { buildTrackShape, type TrackShape } from "./trackShape";

/**
 * A circuit and the model built from it, fetched once per circuit id. `failed` stays set while a
 * retry is loading.
 */
export function useTrackShape(circuitId: string | undefined) {
  const [track, setTrack] = useState<{ circuit: Circuit; shape: TrackShape } | null>(null);
  const [failed, setFailed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!circuitId) return;
    const controller = new AbortController();
    getJson<Circuit>(`/circuits/${circuitId}`, controller.signal)
      // Building is inside the chain, so a circuit the model can't be built from is an error too.
      .then((circuit) => {
        const shape = buildTrackShape(circuit);
        if (controller.signal.aborted) return;
        setTrack({ circuit, shape });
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

  return { circuit: track?.circuit ?? null, shape: track?.shape ?? null, failed, loading, retry };
}
