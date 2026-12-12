import { useState } from "react";
import { FlatList, StyleSheet } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { filterRaceControl, type RaceControlEntry, type RaceControlFilter } from "@/api/raceControl";
import { AppText, RaceControlRow } from "@/components/ui";
import { spacing } from "@/theme";

import { ModalSheet } from "./ModalSheet";
import { RaceControlFilters } from "./RaceControlFilters";

const BOTTOM_EDGES = ["bottom"] as const;

const KEEP_POSITION = { minIndexForVisible: 0, autoscrollToTopThreshold: spacing.lg };

type Props = {
  open: boolean;
  onClose: () => void;
  entries: readonly RaceControlEntry[] | null;
  lap: number;
  totalLaps: number;
};

function RaceControlList({ entries }: Pick<Props, "entries">) {
  const [filter, setFilter] = useState<RaceControlFilter>("All");

  return (
    <>
      <RaceControlFilters selected={filter} onSelect={setFilter} />
      <FlatList
        key={filter}
        data={filterRaceControl(entries ?? [], filter)}
        keyExtractor={(entry) => entry.id}
        renderItem={({ item }) => <RaceControlRow {...item} />}
        ListEmptyComponent={
          entries ? (
            <AppText variant="callout" color="textSecondary" style={styles.empty}>
              {`No ${filter === "All" ? "messages" : filter.toLowerCase()} yet`}
            </AppText>
          ) : undefined
        }
        ListFooterComponent={<SafeAreaView edges={BOTTOM_EDGES} />}
        maintainVisibleContentPosition={KEEP_POSITION}
        style={styles.list}
        contentContainerStyle={styles.listContent}
      />
    </>
  );
}

export function RaceControlSheet({ open, onClose, entries, lap, totalLaps }: Props) {
  return (
    <ModalSheet
      open={open}
      onClose={onClose}
      title="Race control"
      subtitle={entries ? `Lap ${lap}/${totalLaps} · newest first · times in laps` : undefined}
    >
      <RaceControlList entries={entries} />
    </ModalSheet>
  );
}

const styles = StyleSheet.create({
  list: {
    flex: 1,
  },
  listContent: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.lg,
    gap: spacing.sm,
  },
  empty: {
    paddingVertical: spacing.xxxl,
    textAlign: "center",
  },
});
