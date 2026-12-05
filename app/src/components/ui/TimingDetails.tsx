import { StyleSheet, View } from "react-native";

import { spacing } from "@/theme";

import { AppText } from "./AppText";
import { SectorSplits, type SectorSplit } from "./SectorSplits";

export type TimingStat = {
  value: string;
  label: string;
};

export type TimingDetailsData = {
  sectors: readonly SectorSplit[];
  stats: readonly TimingStat[];
};

type Props = TimingDetailsData & {
  highlighted?: boolean;
};

const COLUMNS = 3;

export function TimingDetails({ sectors, stats, highlighted = false }: Props) {
  const columns = Array.from({ length: COLUMNS }, (_, index) => stats[index]);

  return (
    <View style={styles.details}>
      <SectorSplits sectors={sectors} highlighted={highlighted} />
      {stats.length > 0 ? (
        <View style={styles.stats}>
          {columns.map((stat, index) => (
            <View
              key={stat?.label ?? index}
              accessible={stat !== undefined}
              accessibilityLabel={stat ? `${stat.label} ${stat.value}` : undefined}
              style={styles.stat}
            >
              {stat ? (
                <>
                  <AppText variant="label" color={highlighted ? "onHighlight" : "text"} tabular>
                    {stat.value}
                  </AppText>
                  <AppText variant="caption" color={highlighted ? "onHighlightSecondary" : "textSecondary"}>
                    {stat.label}
                  </AppText>
                </>
              ) : null}
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  details: {
    gap: spacing.md,
  },
  stats: {
    flexDirection: "row",
    gap: spacing.sm,
  },
  stat: {
    flex: 1,
    gap: spacing.xs,
  },
});
