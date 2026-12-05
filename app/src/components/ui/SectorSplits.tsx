import { useEffect } from "react";
import { View, type StyleProp, type ViewStyle } from "react-native";
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";

import { createThemedStyles, palette, radii, spacing } from "@/theme";

import { AppText } from "./AppText";

export type SectorStatus = "personalBest" | "sessionBest" | "noImprovement" | "inProgress" | "none";

export type SectorSplit = {
  label: string;
  note?: string;
  status: SectorStatus;
};

type Props = {
  sectors: readonly SectorSplit[];
  highlighted?: boolean;
};

const STATUS_LABELS: Record<SectorStatus, string | null> = {
  personalBest: "personal best",
  sessionBest: "session best",
  noImprovement: null,
  inProgress: "in progress",
  none: null,
};

const BLINK_MS = 600;
const BLINK_OPACITY = 0.25;

function BlinkingBar({ style }: { style: StyleProp<ViewStyle> }) {
  const reducedMotion = useReducedMotion();
  const opacity = useSharedValue(1);

  useEffect(() => {
    if (reducedMotion) return;
    opacity.value = withRepeat(withTiming(BLINK_OPACITY, { duration: BLINK_MS }), -1, true);
    return () => cancelAnimation(opacity);
  }, [opacity, reducedMotion]);

  const animatedStyle = useAnimatedStyle(() => ({ opacity: opacity.value }));

  return <Animated.View style={[style, animatedStyle]} />;
}

export function SectorSplits({ sectors, highlighted = false }: Props) {
  const styles = useStyles();

  return (
    <View style={styles.row}>
      {sectors.map((sector) => {
        const description = [sector.label, sector.note, STATUS_LABELS[sector.status]].filter(Boolean).join(", ");
        const barStyle = [styles.bar, styles[sector.status]];
        return (
          <View key={sector.label} accessible accessibilityLabel={description} style={styles.sector}>
            {sector.status === "inProgress" ? <BlinkingBar style={barStyle} /> : <View style={barStyle} />}
            <AppText variant="label" color={highlighted ? "onHighlight" : "text"} tabular>
              {sector.label}
            </AppText>
            {sector.note ? (
              <AppText variant="caption" color={highlighted ? "onHighlightSecondary" : "textSecondary"} tabular>
                {sector.note}
              </AppText>
            ) : null}
          </View>
        );
      })}
    </View>
  );
}

const useStyles = createThemedStyles(({ colors }) => ({
  row: {
    flexDirection: "row",
    gap: spacing.sm,
    paddingTop: spacing.sm,
  },
  sector: {
    flex: 1,
    gap: spacing.xs,
  },
  bar: {
    height: spacing.xs,
    borderRadius: radii.sm,
  },
  personalBest: {
    backgroundColor: palette.personalBest,
  },
  sessionBest: {
    backgroundColor: palette.sessionBest,
  },
  noImprovement: {
    backgroundColor: palette.noImprovement,
  },
  inProgress: {
    backgroundColor: colors.textSecondary,
  },
  none: {
    backgroundColor: colors.border,
  },
}));
