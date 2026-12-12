import { useWindowDimensions, View } from "react-native";

import { createThemedStyles, radii, spacing } from "@/theme";

import { AppText } from "./AppText";
import { RaceControlBadge, type RaceControlKind } from "./RaceControlBadge";

export type RaceControlRowProps = {
  kind: RaceControlKind;
  lap: number | null;
  title: string;
  note?: string;
};

const MAX_ONE_LINE_FONT_SCALE = 1.3;

export function RaceControlRow({ kind, lap, title, note }: RaceControlRowProps) {
  const styles = useStyles();
  const { fontScale } = useWindowDimensions();
  const wraps = fontScale > MAX_ONE_LINE_FONT_SCALE;
  const lines = wraps ? undefined : 1;

  return (
    <View
      accessible
      accessibilityLabel={[lap && `Lap ${lap}`, title, note].filter(Boolean).join(", ")}
      style={[styles.row, fontScale > 1 && styles.rowLargeText]}
    >
      <View>
        <RaceControlBadge kind={kind} lap={lap} />
      </View>
      <View style={[styles.texts, wraps && styles.textsWrapped]}>
        <AppText variant="bodyStrong" numberOfLines={lines}>
          {title}
        </AppText>
        {note ? (
          <AppText variant="footnote" color="textSecondary" numberOfLines={lines}>
            {note}
          </AppText>
        ) : null}
      </View>
    </View>
  );
}

const useStyles = createThemedStyles(({ colors }) => ({
  row: {
    flexDirection: "row",
    minHeight: 60,
    borderRadius: radii.md,
    borderCurve: "continuous",
    overflow: "hidden",
    backgroundColor: colors.surfaceElevated,
  },
  rowLargeText: { minHeight: 68 },
  texts: {
    flex: 1,
    justifyContent: "center",
    paddingVertical: spacing.sm,
    paddingLeft: spacing.md,
    paddingRight: spacing.sm,
  },
  textsWrapped: { paddingLeft: spacing.xxl },
}));
