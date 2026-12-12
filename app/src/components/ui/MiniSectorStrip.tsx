import { memo, useEffect } from "react";
import { View } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";

import { createThemedStyles, palette, spacing } from "@/theme";

export type MiniSectorStatus = "none" | "noImprovement" | "personalBest" | "sessionBest" | "pitLane";

type Props = {
  sectors: readonly MiniSectorStatus[];
};

const BAR = { width: 5, height: 16, radius: 2 };
const GAP = spacing.xs;
const STRIDE = BAR.width + GAP;
const VISIBLE = 6;
const UPCOMING = 2;
const VIEWPORT_WIDTH = VISIBLE * STRIDE - GAP;

function lastDriven(sectors: readonly MiniSectorStatus[]): number {
  for (let index = sectors.length - 1; index >= 0; index--) {
    if (sectors[index] !== "none") return index;
  }
  return -1;
}

const Bar = memo(function Bar({ status }: { status: MiniSectorStatus }) {
  const styles = useStyles();
  return <View style={[styles.bar, styles[status]]} />;
});

export function MiniSectorStrip({ sectors }: Props) {
  const styles = useStyles();
  const firstVisible = Math.min(
    Math.max(0, lastDriven(sectors) + 1 + UPCOMING - VISIBLE),
    Math.max(0, sectors.length - VISIBLE),
  );
  const offset = useSharedValue(firstVisible * STRIDE);

  useEffect(() => {
    offset.value = withTiming(firstVisible * STRIDE);
  }, [offset, firstVisible]);

  const slide = useAnimatedStyle(() => ({ transform: [{ translateX: -offset.value }] }));

  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.viewport}>
      <Animated.View style={[styles.strip, slide]}>
        {sectors.map((status, index) => (
          <Bar key={index} status={status} />
        ))}
      </Animated.View>
    </View>
  );
}

const useStyles = createThemedStyles(({ colors }) => ({
  viewport: {
    width: VIEWPORT_WIDTH,
    overflow: "hidden",
  },
  strip: {
    flexDirection: "row",
    alignSelf: "flex-start",
    gap: GAP,
  },
  bar: {
    width: BAR.width,
    height: BAR.height,
    borderRadius: BAR.radius,
  },
  none: {
    backgroundColor: colors.border,
  },
  noImprovement: {
    backgroundColor: palette.noImprovement,
  },
  personalBest: {
    backgroundColor: palette.personalBest,
  },
  sessionBest: {
    backgroundColor: palette.sessionBest,
  },
  pitLane: {
    backgroundColor: colors.textSecondary,
  },
}));
