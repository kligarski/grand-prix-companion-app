import { View } from "react-native";

import { createThemedStyles, palette, SLANT, spacing } from "@/theme";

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

type Props = {
  kind: RaceControlKind;
  lap?: number | null;
};

const BADGE_WIDTH = 60;
const LEAN = 7;
const MAX_FONT_SCALE = 1.3;

export function RaceControlBadge({ kind, lap }: Props) {
  const styles = useStyles();
  const { label, fill, text = "onColor", striped }: Badge = BADGES[kind];

  return (
    <View style={styles.badge}>
      <View style={[styles.fill, styles[fill]]} />
      {striped ? <View style={styles.stripes} /> : null}
      <AppText variant="label" maxFontSizeMultiplier={MAX_FONT_SCALE} style={styles[text]}>
        {label}
      </AppText>
      {lap ? (
        <AppText variant="badge" tabular maxFontSizeMultiplier={MAX_FONT_SCALE} style={styles[text]}>
          {`L${lap}`}
        </AppText>
      ) : null}
    </View>
  );
}

const useStyles = createThemedStyles(({ colors }) => ({
  badge: {
    flexGrow: 1,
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
}));
