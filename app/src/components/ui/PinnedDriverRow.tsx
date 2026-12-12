import { Pressable, View, type LayoutChangeEvent } from "react-native";

import { createThemedStyles, radii, spacing } from "@/theme";

import { AppText } from "./AppText";
import { PositionBadge } from "./PositionBadge";
import { TeamStripe } from "./TeamStripe";
import { TyreBadge, type TyreCompound } from "./TyreBadge";

type Props = {
  position: number | string;
  code: string;
  name?: string;
  teamColor: string;
  value?: string;
  tyre?: TyreCompound;
  tyreLaps?: number;
  label?: string;
  retired?: boolean;
  onPress?: () => void;
  onLayout?: (event: LayoutChangeEvent) => void;
};

export function PinnedDriverRow({
  position,
  code,
  name,
  teamColor,
  value,
  tyre,
  tyreLaps,
  label = "Your driver",
  retired = false,
  onPress,
  onLayout,
}: Props) {
  const styles = useStyles();
  const title = name ? `${code} · ${name.toLocaleUpperCase()}` : code;
  const laps = tyreLaps === undefined ? null : `${tyreLaps} ${tyreLaps === 1 ? "lap" : "laps"}`;
  const description = [position, code, name, label, tyre && `${tyre.toLowerCase()} tyre`, laps, value]
    .filter(Boolean)
    .join(", ");

  return (
    <Pressable
      onPress={onPress}
      onLayout={onLayout}
      accessible
      accessibilityRole={onPress ? "button" : undefined}
      accessibilityLabel={description}
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}
    >
      <PositionBadge position={position} size="lg" rounded={false} muted={retired} />
      <View style={styles.body}>
        <View style={styles.titleRow}>
          <TeamStripe color={teamColor} />
          <AppText variant="headline" color="onHighlight" numberOfLines={1} style={styles.title}>
            {title}
          </AppText>
        </View>
        <View style={styles.subtitleRow}>
          <AppText variant="callout" color="onHighlightSecondary">
            {label}
          </AppText>
          {tyre ? (
            <>
              <AppText variant="callout" color="onHighlightSecondary">
                ·
              </AppText>
              <TyreBadge compound={tyre} highlighted />
            </>
          ) : null}
          {laps ? (
            <AppText variant="callout" color="onHighlightSecondary" tabular>
              {laps}
            </AppText>
          ) : null}
        </View>
      </View>
      {value ? (
        <AppText variant="headline" color={retired ? "onHighlightSecondary" : "onHighlight"} tabular>
          {value}
        </AppText>
      ) : null}
    </Pressable>
  );
}

const useStyles = createThemedStyles(({ colors }) => ({
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    paddingRight: spacing.lg,
    borderRadius: radii.lg,
    borderCurve: "continuous",
    overflow: "hidden",
    backgroundColor: colors.highlight,
  },
  pressed: {
    opacity: 0.8,
  },
  body: {
    flex: 1,
    gap: spacing.xxs,
  },
  titleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  title: {
    flexShrink: 1,
  },
  subtitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
  },
}));
