import { memo } from "react";
import { StyleSheet, View } from "react-native";

import type { Exchange } from "@/assistant/useRaceAssistant";
import { AppText } from "@/components/ui";
import { createThemedStyles, radii, spacing } from "@/theme";

/** "8 s behind live", "1 min 5 s behind live", or "live" without a delay. */
function formatDelay(delayMs: number): string {
  const seconds = Math.round(delayMs / 1000);
  if (seconds === 0) return "live";
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  if (minutes === 0) return `${seconds} s behind live`;
  return rest === 0 ? `${minutes} min behind live` : `${minutes} min ${rest} s behind live`;
}

/** What the answer bubble shows while there's no text yet, or after the viewer stopped it. */
function placeholder({ status, lookingUp }: Exchange): string {
  if (status === "stopped") return "Stopped.";
  return lookingUp ? "Looking up…" : "Thinking…";
}

/**
 * One question and its answer: the question on the right in the accent colour, the answer on the
 * left, with the moment of the race it describes and what the assistant looked up. Memoized: while
 * an answer streams, only its own exchange changes.
 */
export const AssistantExchange = memo(function AssistantExchange({ exchange }: { exchange: Exchange }) {
  const styles = useStyles();
  const { question, answer, status, lap, delayMs, lookups } = exchange;
  const caption = [`Lap ${lap}`, formatDelay(delayMs), status === "stopped" && answer ? "stopped" : null]
    .filter(Boolean)
    .join(" · ");

  return (
    <View style={layout.exchange}>
      <View style={[styles.bubble, styles.question]}>
        <AppText variant="callout" color="onPrimary" selectable>
          {question}
        </AppText>
      </View>
      <View style={layout.answerColumn}>
        <View style={[styles.bubble, styles.answer]}>
          {answer ? (
            <AppText variant="callout" color={status === "failed" ? "textSecondary" : "text"} selectable>
              {answer}
            </AppText>
          ) : (
            <AppText variant="callout" color="textSecondary">
              {placeholder(exchange)}
            </AppText>
          )}
        </View>
        <View style={layout.caption}>
          <AppText variant="caption" color="textSecondary">
            {caption}
          </AppText>
          {lookups.length > 0 ? (
            <AppText variant="caption" color="textSecondary">
              {`Looked up: ${lookups.join(", ")}`}
            </AppText>
          ) : null}
        </View>
      </View>
    </View>
  );
});

const layout = StyleSheet.create({
  exchange: {
    gap: spacing.md,
  },
  answerColumn: {
    alignItems: "flex-start",
    gap: spacing.xs,
    maxWidth: "85%",
  },
  caption: {
    paddingHorizontal: spacing.sm,
    gap: spacing.xxs,
  },
});

const useStyles = createThemedStyles(({ colors }) => ({
  bubble: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderRadius: radii.lg,
    maxWidth: "85%",
  },
  question: {
    alignSelf: "flex-end",
    backgroundColor: colors.primary,
  },
  // The column already limits the width.
  answer: {
    maxWidth: "100%",
    backgroundColor: colors.surface,
  },
}));
