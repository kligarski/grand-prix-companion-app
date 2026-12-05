import { useIsFocused } from "expo-router";
import { useEffect } from "react";
import { BackHandler, StyleSheet, View } from "react-native";
import { GestureDetector, GestureHandlerRootView } from "react-native-gesture-handler";

import { useCarPins } from "@/ar/carPins";
import type { TrackShape } from "@/ar/trackShape";
import { TrackView } from "@/ar/TrackView";
import { useMapCamera } from "@/ar/useMapCamera";
import { WithTrackShape } from "@/ar/WithTrackShape";
import { ArButton } from "@/components/ArButton";
import { COLLAPSED_SHEET_HEIGHT } from "@/components/LiveTimingSheet";
import { spacing, useTheme } from "@/theme";

type Props = {
  /** Whether the map has the whole screen, with the timing sheet out of the way. */
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Whether to show the map; until then it only gets ready, out of sight. */
  ready: boolean;
};

/** The top of the view the model keeps clear of, for the AR button. It sits that much lower. */
const COVERED_TOP = 0.08;

function TrackMap({ shape, ready, open, onOpenChange }: Props & { shape: TrackShape }) {
  const { colors } = useTheme();
  const cars = useCarPins(shape);
  // Under another screen (AR) the map is out of sight, so it pauses: see `TrackView`'s `paused`.
  const focused = useIsFocused();
  const toggle = () => onOpenChange(!open);
  const camera = useMapCamera({ open, coveredBottom: COLLAPSED_SHEET_HEIGHT, onTap: toggle });

  // Back closes the map before it leaves the screen.
  useEffect(() => {
    if (!open) return;
    const subscription = BackHandler.addEventListener("hardwareBackPress", () => {
      onOpenChange(false);
      return true;
    });
    return () => subscription.remove();
  }, [open, onOpenChange]);

  return (
    // Invisible until `ready`, but there from the start: its GL context takes a while to arrive. Never
    // flattened: showing it would otherwise move the GL view to another native parent, and it would
    // start over with a new, empty surface.
    <View style={[styles.fill, !ready && styles.hidden]} collapsable={false} pointerEvents={ready ? "auto" : "none"}>
      <GestureHandlerRootView style={styles.fill}>
        <GestureDetector gesture={camera.gesture}>
          <View
            style={styles.fill}
            collapsable={false}
            accessible
            accessibilityRole="button"
            accessibilityLabel="Track map"
            accessibilityHint={open ? "Shows the timing again" : "Shows the map larger, to turn and zoom"}
            accessibilityState={{ expanded: open }}
            onAccessibilityTap={toggle}
          >
            <TrackView
              shape={shape}
              cars={cars}
              paused={!focused}
              orbit={camera.orbit}
              coveredTop={COVERED_TOP}
              coveredBottom={camera.coveredBottom}
              background={colors.background}
              style={styles.fill}
            />
          </View>
        </GestureDetector>
      </GestureHandlerRootView>
      {/* Outside the gesture root, or the map's tap takes the touch before the button gets it. */}
      <View style={styles.arButton}>
        <ArButton />
      </View>
    </View>
  );
}

/**
 * The track with the cars on it, for the live timing screen. It fills the screen under the timing
 * sheet and sits in the part the sheet leaves free. Tapping it opens it: the screen hides the sheet
 * and the map comes closer and can be turned and zoomed; tapping again, or back, closes it.
 *
 * The map starts loading with the screen and shows once `ready`, together with the timing rows.
 */
export function LiveTrackMap(props: Props) {
  return (
    <WithTrackShape messageStyle={styles.aboveSheet}>{(shape) => <TrackMap shape={shape} {...props} />}</WithTrackShape>
  );
}

const styles = StyleSheet.create({
  fill: {
    flex: 1,
  },
  hidden: {
    opacity: 0,
  },
  aboveSheet: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: `${COLLAPSED_SHEET_HEIGHT * 100}%`,
  },
  arButton: {
    position: "absolute",
    top: spacing.lg,
    right: spacing.lg,
  },
});
