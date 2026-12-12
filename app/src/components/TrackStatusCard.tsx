import { StyleSheet } from "react-native";
import Animated, { LinearTransition } from "react-native-reanimated";

import type { TrackStatus } from "@/api/protocol";
import { TRACK_STATUS_LABELS } from "@/api/timing";
import { AppText, Card, FadingText, HazardStripes, RollingView } from "@/components/ui";
import { palette, spacing } from "@/theme";

const BADGES: Record<TrackStatus, string> = {
  green: "GRN",
  yellow: "YEL",
  sc: "SC",
  vsc: "VSC",
  vscEnding: "VSC",
  red: "RED",
};

const MAX_FONT_SCALE = 1.3;

type Props = {
  status: TrackStatus;
  place: string | undefined;
};

export function TrackStatusCard({ status, place }: Props) {
  const title = TRACK_STATUS_LABELS[status] ?? "Track clear";
  const badge = BADGES[status];

  return (
    <RollingView face={status} style={styles.container}>
      <Card
        accessible
        accessibilityLabel={[title, place].filter(Boolean).join(", ")}
        style={[styles.card, status === "green" && styles.green, status === "red" && styles.red]}
      >
        {badge.endsWith("SC") ? <HazardStripes /> : null}
        <AppText variant="title" maxFontSizeMultiplier={MAX_FONT_SCALE} style={styles.text}>
          {badge}
        </AppText>
        <Animated.View layout={LinearTransition} style={styles.texts}>
          <AppText variant="label" maxFontSizeMultiplier={MAX_FONT_SCALE} style={styles.text}>
            {title}
          </AppText>
          <FadingText text={place} variant="badge" maxFontSizeMultiplier={MAX_FONT_SCALE} style={styles.text} />
        </Animated.View>
      </Card>
    </RollingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  card: {
    flexGrow: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    paddingVertical: spacing.sm,
    overflow: "hidden",
    backgroundColor: palette.flagYellow,
  },
  green: {
    backgroundColor: palette.flagGreen,
  },
  red: {
    backgroundColor: palette.flagRed,
  },
  text: {
    color: palette.black,
    textTransform: "uppercase",
  },
  texts: {
    flex: 1,
  },
});
