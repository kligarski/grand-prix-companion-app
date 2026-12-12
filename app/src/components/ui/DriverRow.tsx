import type { ReactNode } from "react";
import { Pressable, View, type LayoutChangeEvent } from "react-native";
import Animated, { useAnimatedStyle, type SharedTransition } from "react-native-reanimated";

import { createThemedStyles, radii, spacing } from "@/theme";

import { AppText } from "./AppText";
import { Collapsible, useCollapsible } from "./Collapsible";
import { POSITION_BADGE_WIDTH, PositionBadge } from "./PositionBadge";
import { TeamStripe } from "./TeamStripe";

type Props = {
  position: number | string;
  /** Three-letter code, e.g. "VER". */
  code: string;
  /** Optional name shown after the code, e.g. "Verstappen". */
  name?: string;
  teamColor: string;
  /** Lap time, gap or interval on the right, e.g. "1:29.884", "+0.118", "LEADER". */
  value?: string;
  /** Extra content after the value, e.g. a tyre badge. */
  trailing?: ReactNode;
  isFavourite?: boolean;
  retired?: boolean;
  favouriteLabel?: string;
  onPress?: () => void;
  onLayout?: (event: LayoutChangeEvent) => void;
  expanded?: boolean;
  /** Expanded details shown under the row (timing sector breakdown). */
  renderDetails?: () => ReactNode;
  onDetailsHeightChange?: (delta: number) => void;
  sharedTransitionTag?: string;
  sharedTransitionStyle?: SharedTransition;
};

export function DriverRow({
  position,
  code,
  name,
  teamColor,
  value,
  trailing,
  isFavourite = false,
  retired = false,
  favouriteLabel = "your driver",
  onPress,
  onLayout,
  expanded,
  renderDetails,
  onDetailsHeightChange,
  sharedTransitionTag,
  sharedTransitionStyle,
}: Props) {
  const styles = useStyles();
  const secondaryColor = isFavourite ? "onHighlightSecondary" : "textSecondary";
  const textColor = retired ? secondaryColor : isFavourite ? "onHighlight" : "text";
  const subtitle = [name, isFavourite ? favouriteLabel : null].filter(Boolean).join(" · ");
  const containerStyle = [styles.container, isFavourite && styles.containerFavourite];
  const collapsible = useCollapsible(expanded ?? false);
  const { progress } = collapsible;
  const badgeCorner = useAnimatedStyle(() => ({ borderBottomLeftRadius: radii.md * (1 - progress.value) }));

  const content = (
    <>
      <View style={styles.header}>
        <Animated.View style={[styles.badgeClip, badgeCorner]}>
          <PositionBadge position={position} rounded={false} muted={retired} />
        </Animated.View>
        <View style={styles.headerContent}>
          <TeamStripe color={teamColor} />
          <AppText variant="headline" color={textColor}>
            {code}
          </AppText>
          {subtitle ? (
            <AppText variant="callout" color={secondaryColor} numberOfLines={1} style={styles.subtitle}>
              {subtitle}
            </AppText>
          ) : null}
          <View style={styles.spacer} />
          {value ? (
            <AppText variant="headline" color={textColor} tabular>
              {value}
            </AppText>
          ) : null}
          {trailing}
        </View>
      </View>
      {renderDetails ? (
        <Collapsible
          state={collapsible}
          render={() => <View style={styles.details}>{renderDetails()}</View>}
          onHeightChange={onDetailsHeightChange}
        />
      ) : null}
    </>
  );

  const shared = sharedTransitionTag !== undefined;
  const rowLayout = shared ? undefined : onLayout;

  const row = onPress ? (
    <Pressable
      onPress={onPress}
      onLayout={rowLayout}
      accessibilityRole="button"
      accessibilityState={expanded === undefined ? undefined : { expanded }}
      style={({ pressed }) => [containerStyle, pressed && styles.pressed]}
    >
      {content}
    </Pressable>
  ) : (
    <View accessible onLayout={rowLayout} style={containerStyle}>
      {content}
    </View>
  );

  if (!shared) return row;

  return (
    <Animated.View
      sharedTransitionTag={sharedTransitionTag}
      sharedTransitionStyle={sharedTransitionStyle}
      onLayout={onLayout}
      style={containerStyle}
    >
      {row}
    </Animated.View>
  );
}

const useStyles = createThemedStyles(({ colors }) => ({
  container: {
    borderRadius: radii.md,
    overflow: "hidden",
    backgroundColor: colors.surfaceElevated,
  },
  containerFavourite: {
    backgroundColor: colors.highlight,
  },
  pressed: {
    opacity: 0.8,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
  },
  badgeClip: {
    overflow: "hidden",
  },
  headerContent: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
  },
  subtitle: {
    flexShrink: 1,
  },
  spacer: {
    flex: 1,
  },
  details: {
    paddingLeft: POSITION_BADGE_WIDTH + spacing.md,
    paddingRight: spacing.md,
    paddingBottom: spacing.md,
  },
}));
