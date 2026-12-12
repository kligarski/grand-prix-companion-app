import { useWindowDimensions, View } from "react-native";

import { createThemedStyles, palette, radii, SLANT, spacing } from "@/theme";

import { AppText } from "./AppText";

type Badge = {
  label: string;
  fill: "yellow" | "orange" | "red" | "green" | "blue" | "slate" | "inverted" | "neutral";
  text?: "onColor" | "onDark" | "onInverted";
  striped?: boolean;
};

const BADGES = {
  safetyCar: { label: "SC", fill: "yellow", striped: true },
  virtualSafetyCar: { label: "VSC", fill: "yellow", striped: true },
  yellow: { label: "YEL", fill: "yellow" },
  red: { label: "RED", fill: "red" },
  green: { label: "GRN", fill: "green" },
  chequered: { label: "FIN", fill: "inverted", text: "onInverted" },
  warning: { label: "B/W", fill: "inverted", text: "onInverted" },
  overtake: { label: "OVT", fill: "blue" },
  incident: { label: "INC", fill: "slate", text: "onDark" },
  investigation: { label: "INV", fill: "orange" },
  noAction: { label: "NFA", fill: "slate", text: "onDark" },
  penalty: { label: "PEN", fill: "red" },
  deleted: { label: "DEL", fill: "red" },
  other: { label: "FIA", fill: "neutral", text: "onDark" },
} satisfies Record<string, Badge>;

export type RaceControlKind = keyof typeof BADGES;

export type RaceControlRowProps = {
  kind: RaceControlKind;
  lap: number | null;
  title: string;
  note?: string;
};

const BADGE_WIDTH = 60;
const LEAN = 7;
const MAX_ONE_LINE_FONT_SCALE = 1.3;

export function RaceControlRow({ kind, lap, title, note }: RaceControlRowProps) {
  const styles = useStyles();
  const { fontScale } = useWindowDimensions();
  const wraps = fontScale > MAX_ONE_LINE_FONT_SCALE;
  const lines = wraps ? undefined : 1;
  const { label, fill, text = "onColor", striped }: Badge = BADGES[kind];

  return (
    <View
      accessible
      accessibilityLabel={[lap && `Lap ${lap}`, title, note].filter(Boolean).join(", ")}
      style={[styles.row, fontScale > 1 && styles.rowLargeText]}
    >
      <View style={styles.badge}>
        <View style={[styles.fill, styles[fill]]} />
        {striped ? <View style={styles.stripes} /> : null}
        <AppText variant="label" maxFontSizeMultiplier={MAX_ONE_LINE_FONT_SCALE} style={styles[text]}>
          {label}
        </AppText>
        {lap ? (
          <AppText variant="badge" tabular maxFontSizeMultiplier={MAX_ONE_LINE_FONT_SCALE} style={styles[text]}>
            {`L${lap}`}
          </AppText>
        ) : null}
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
  badge: {
    width: BADGE_WIDTH,
    alignItems: "center",
    justifyContent: "center",
    paddingRight: LEAN,
  },
  fill: {
    position: "absolute",
    top: 0,
    bottom: 0,
    left: -BADGE_WIDTH,
    right: LEAN,
    transform: [{ skewX: SLANT }],
  },
  stripes: {
    position: "absolute",
    top: 0,
    bottom: 0,
    left: 0,
    width: spacing.sm,
    backgroundImage: `linear-gradient(135deg, ${palette.black} 25%, transparent 25%, transparent 50%, ${palette.black} 50%, ${palette.black} 75%, transparent 75%)`,
    backgroundSize: "12px 12px",
  },
  yellow: { backgroundColor: palette.flagYellow },
  orange: { backgroundColor: palette.investigation },
  red: { backgroundColor: palette.flagRed },
  green: { backgroundColor: palette.flagGreen },
  blue: { backgroundColor: palette.drs },
  slate: { backgroundColor: palette.incident },
  inverted: { backgroundColor: colors.highlight },
  neutral: { backgroundColor: colors.primaryMuted },
  onColor: { color: palette.black },
  onDark: { color: palette.white },
  onInverted: { color: colors.onHighlight },
  texts: {
    flex: 1,
    justifyContent: "center",
    paddingVertical: spacing.sm,
    paddingLeft: spacing.md,
    paddingRight: spacing.sm,
  },
  textsWrapped: { paddingLeft: spacing.xxl },
}));
