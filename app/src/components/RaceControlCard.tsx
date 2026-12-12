import { Pressable, StyleSheet, View } from "react-native";

import type { RaceControlEntry } from "@/api/raceControl";
import { AppText, Card, Icon } from "@/components/ui";
import { spacing } from "@/theme";

type Props = {
  latest: RaceControlEntry | undefined;
  onPress: () => void;
};

export function RaceControlCard({ latest, onPress }: Props) {
  const overline = latest?.lap ? `Lap ${latest.lap} · Race control` : "Race control";
  const message = latest ? [latest.title, latest.note].filter(Boolean).join(" · ") : "No messages yet";

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${overline}, ${message}`}
      accessibilityHint="Opens all messages"
      style={({ pressed }) => pressed && styles.pressed}
    >
      <Card style={styles.card}>
        <View style={styles.texts}>
          <AppText variant="overline" color="link">
            {overline}
          </AppText>
          <AppText color={latest ? "text" : "textSecondary"} numberOfLines={1}>
            {message}
          </AppText>
        </View>
        <Icon name="chevronRight" size={16} color="textSecondary" />
      </Card>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: spacing.md,
  },
  pressed: {
    opacity: 0.8,
  },
  texts: {
    flex: 1,
    gap: spacing.xxs,
  },
});
