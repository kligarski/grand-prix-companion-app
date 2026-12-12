import { StyleSheet } from "react-native";

import { AppText, Card } from "@/components/ui";
import { spacing } from "@/theme";

type Props = {
  lap: number;
  totalLaps: number;
};

export function LapCard({ lap, totalLaps }: Props) {
  return (
    <Card accessible accessibilityLabel={`Lap ${lap} of ${totalLaps}`} style={styles.card}>
      <AppText variant="overline" color="link">
        Lap
      </AppText>
      <AppText variant="headline" tabular>
        {lap}
        <AppText variant="label" color="textSecondary">
          /{totalLaps}
        </AppText>
      </AppText>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: {
    paddingVertical: spacing.md,
    gap: 0,
  },
});
