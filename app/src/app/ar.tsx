import { useState } from "react";
import { StyleSheet, View } from "react-native";

import { MarkerScene } from "@/ar/MarkerScene";
import { AppText } from "@/components/ui";
import { useScreenHeader } from "@/hooks/useScreenHeader";
import { createThemedStyles, radii, spacing } from "@/theme";

export default function ARTrack() {
  const styles = useStyles();
  const [placed, setPlaced] = useState(false);

  useScreenHeader({ title: "Track in AR" });

  return (
    <View style={layout.screen}>
      <MarkerScene onPlaced={() => setPlaced(true)} />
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
