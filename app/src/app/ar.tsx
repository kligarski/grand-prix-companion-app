import { useState } from "react";
import { StyleSheet, View } from "react-native";

import { useLive, useSessionData } from "@/api/LiveSessionProvider";
import { MarkerScene, type CarPin } from "@/ar/MarkerScene";
import type { TrackShape } from "@/ar/trackShape";
import { useTrackShape } from "@/ar/useTrackShape";
import { ScreenMessage } from "@/components/ScreenMessage";
import { AppText } from "@/components/ui";
import { useScreenHeader } from "@/hooks/useScreenHeader";
import { usePreferences } from "@/preferences/PreferencesProvider";
import { createThemedStyles, radii, spacing } from "@/theme";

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
