import { useState } from "react";
import { StyleSheet, View } from "react-native";

import { useCarPins } from "@/ar/carPins";
import { MarkerScene } from "@/ar/MarkerScene";
import type { TrackShape } from "@/ar/trackShape";
import { WithTrackShape } from "@/ar/WithTrackShape";
import { AppText } from "@/components/ui";
import { useAppeared } from "@/hooks/useAppeared";
import { useScreenHeader } from "@/hooks/useScreenHeader";
import { createThemedStyles, palette, radii, spacing } from "@/theme";

function TrackInAr({ shape }: { shape: TrackShape }) {
  const styles = useStyles();
  const cars = useCarPins(shape);
  const [placed, setPlaced] = useState(false);
  // The AR view is slow to start (camera, renderer). Started once the screen is in, it doesn't hold up
  // the push, nor the screen underneath noticing it's covered: see `useAppeared`.
  const appeared = useAppeared();

  return (
    <View style={layout.screen}>
      {appeared ? <MarkerScene shape={shape} cars={cars} onPlaced={() => setPlaced(true)} /> : null}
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
  useScreenHeader({ title: "Track in AR" });
  return <WithTrackShape>{(shape) => <TrackInAr shape={shape} />}</WithTrackShape>;
}

const layout = StyleSheet.create({
  // Black like the camera view before its first frame.
  screen: {
    flex: 1,
    backgroundColor: palette.black,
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
