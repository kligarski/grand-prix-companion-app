import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";

import { useLive, useSessionData } from "@/api/LiveSessionProvider";
import type { Circuit } from "@/api/protocol";
import { getJson } from "@/api/server";
import { MarkerScene, type CarPin } from "@/ar/MarkerScene";
import { buildTrackShape, type TrackShape } from "@/ar/trackShape";
import { ScreenMessage } from "@/components/ScreenMessage";
import { AppText } from "@/components/ui";
import { useScreenHeader } from "@/hooks/useScreenHeader";
import { usePreferences } from "@/preferences/PreferencesProvider";
import { createThemedStyles, radii, spacing } from "@/theme";

/** The circuit's model, built once per circuit. `failed` stays set while a retry is loading. */
function useTrackShape(circuitId: string | undefined) {
  const [shape, setShape] = useState<TrackShape | null>(null);
  const [failed, setFailed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!circuitId) return;
    const controller = new AbortController();
    getJson<Circuit>(`/circuits/${circuitId}`, controller.signal)
      // Building is inside the chain, so a circuit the model can't be built from is an error too.
      .then((circuit) => {
        const built = buildTrackShape(circuit);
        if (controller.signal.aborted) return;
        setShape(built);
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

  return { shape, failed, loading, retry };
}

function TrackInAr({ shape }: { shape: TrackShape }) {
  const styles = useStyles();
  const { session } = useSessionData();
  const { live } = useLive();
  const { favouriteDriverCode } = usePreferences();
  const [placed, setPlaced] = useState(false);

  const positions = live?.positions?.cars ?? {};
  const cars: CarPin[] = (session?.drivers ?? []).flatMap((driver) => {
    const position = positions[driver.number];
    if (!position) return [];
    return {
      number: driver.number,
      position: shape.place(position),
      colour: driver.teamColour,
      favourite: driver.code === favouriteDriverCode,
    };
  });

  return (
    <View style={layout.screen}>
      <MarkerScene shape={shape} cars={cars} onPlaced={() => setPlaced(true)} />
      {placed ? null : (
        <View style={layout.hintArea} pointerEvents="none">
          <View style={styles.hint}>
            <AppText variant="callout">Point the camera at the marker</AppText>
          </View>
        </View>
      )}
    </View>
  );
}

export default function ARTrack() {
  const { session, sessionError, loading: sessionLoading, reload } = useSessionData();
  const { shape, failed, loading, retry } = useTrackShape(session?.circuitId);

  useScreenHeader({ title: "Track in AR" });

  if (!session) {
    return sessionError && !sessionLoading ? (
      <ScreenMessage message="Couldn't load the session" onRetry={reload} />
    ) : (
      <ScreenMessage message="Loading…" loading />
    );
  }
  if (!shape) {
    return failed && !loading ? (
      <ScreenMessage message="Couldn't load the track" onRetry={retry} />
    ) : (
      <ScreenMessage message="Loading…" loading />
    );
  }
  return <TrackInAr shape={shape} />;
}

const layout = StyleSheet.create({
  screen: {
    flex: 1,
  },
  hintArea: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: spacing.xl,
    alignItems: "center",
  },
});

const useStyles = createThemedStyles(({ colors }) => ({
  hint: {
    backgroundColor: colors.sheet,
    borderRadius: radii.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
  },
}));
