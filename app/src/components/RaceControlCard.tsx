import { useEffect, useState } from "react";
import { Pressable, StyleSheet } from "react-native";
import Animated, { FadeIn, FadeInLeft, FadeOut, FadeOutLeft, LayoutAnimationConfig } from "react-native-reanimated";

import type { TrackStatus } from "@/api/protocol";
import type { RaceControlEntry } from "@/api/raceControl";
import { TRACK_STATUS_LABELS } from "@/api/timing";
import { AppText, Card, FadingText, Icon, RaceControlBadge, RollingView, type RaceControlKind } from "@/components/ui";
import { spacing } from "@/theme";

const STATUS_KINDS: Record<TrackStatus, RaceControlKind> = {
  green: "green",
  yellow: "yellow",
  sc: "safetyCar",
  vsc: "virtualSafetyCar",
  vscEnding: "virtualSafetyCar",
  red: "red",
};

const GREEN_SHOWN_MS = 8000;
const MAX_FONT_SCALE = 1.3;
const FADE_OUT_MS = 150;
const TEXTS_IN = FadeIn.duration(250).delay(FADE_OUT_MS);
const TEXTS_OUT = FadeOut.duration(FADE_OUT_MS);
const BADGE_IN = FadeInLeft.delay(FADE_OUT_MS);
const BADGE_OUT = FadeOutLeft.duration(FADE_OUT_MS);

type Props = {
  latest: RaceControlEntry | undefined;
  status: TrackStatus;
  onPress: () => void;
};

function useBadgeShown(status: TrackStatus) {
  const green = status === "green";
  const [shown, setShown] = useState(!green);
  if (!green && !shown) setShown(true);

  useEffect(() => {
    if (!green) return;
    const timer = setTimeout(() => setShown(false), GREEN_SHOWN_MS);
    return () => clearTimeout(timer);
  }, [green]);

  return shown;
}

export function RaceControlCard({ latest, status, onPress }: Props) {
  const badgeShown = useBadgeShown(status);
  const overline = latest?.lap ? `Lap ${latest.lap} · Race control` : "Race control";
  const message = latest ? [latest.title, latest.note].filter(Boolean).join(" · ") : "No messages yet";
  const kind = STATUS_KINDS[status];

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={[TRACK_STATUS_LABELS[status], overline, message].filter(Boolean).join(", ")}
      accessibilityHint="Opens all messages"
      style={({ pressed }) => [styles.fill, pressed && styles.pressed]}
    >
      <Card style={styles.card}>
        <LayoutAnimationConfig skipEntering>
          {badgeShown ? (
            <Animated.View entering={BADGE_IN} exiting={BADGE_OUT} style={styles.badge}>
              <RollingView face={kind} style={styles.fill}>
                <RaceControlBadge kind={kind} />
              </RollingView>
            </Animated.View>
          ) : null}
          <Animated.View
            key={badgeShown ? "beside" : "alone"}
            entering={TEXTS_IN}
            exiting={TEXTS_OUT}
            style={[styles.texts, badgeShown && styles.textsBesideBadge]}
          >
            {badgeShown ? (
              <FadingText
                text={message}
                variant="calloutStrong"
                numberOfLines={2}
                maxFontSizeMultiplier={MAX_FONT_SCALE}
              >
                {latest?.title ?? message}
                {latest?.note ? (
                  <AppText
                    variant="footnote"
                    color="textSecondary"
                    maxFontSizeMultiplier={MAX_FONT_SCALE}
                    style={styles.note}
                  >
                    {`\n${latest.note}`}
                  </AppText>
                ) : null}
              </FadingText>
            ) : (
              <>
                <FadingText text={overline} variant="overline" color="link" />
                <FadingText
                  text={message}
                  variant="callout"
                  color={latest ? "text" : "textSecondary"}
                  numberOfLines={1}
                />
              </>
            )}
          </Animated.View>
        </LayoutAnimationConfig>
        <Icon name="chevronRight" size={16} color="textSecondary" />
      </Card>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  fill: {
    flex: 1,
  },
  card: {
    flexGrow: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    padding: 0,
    paddingRight: spacing.md,
    overflow: "hidden",
  },
  pressed: {
    opacity: 0.8,
  },
  badge: {
    alignSelf: "stretch",
  },
  texts: {
    flex: 1,
    alignSelf: "stretch",
    justifyContent: "center",
    gap: spacing.xxs,
    paddingVertical: spacing.md,
    paddingLeft: spacing.lg,
  },
  textsBesideBadge: {
    paddingLeft: 0,
  },
  note: {
    fontWeight: "400",
  },
});
