import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";

import { spacing } from "@/theme";

import { DriverRow } from "./DriverRow";
import { MiniSectorStrip, type MiniSectorStatus } from "./MiniSectorStrip";
import { topWithFavourite } from "./topWithFavourite";
import { TyreBadge, type TyreCompound } from "./TyreBadge";

export type DriverTableEntry = {
  position: number | string;
  code: string;
  name?: string;
  teamColor: string;
  value?: string;
  tyre?: TyreCompound;
  miniSectors?: readonly MiniSectorStatus[];
  retired?: boolean;
};

type Props<T extends DriverTableEntry> = {
  entries: readonly T[];
  favouriteCode?: string;
  limit?: number;
  showNames?: boolean;
  expandedCode?: string;
  onEntryPress?: (entry: T) => void;
  renderDetails?: (entry: T) => ReactNode;
};

export function DriverTable<T extends DriverTableEntry>({
  entries,
  favouriteCode,
  limit,
  showNames = false,
  expandedCode,
  onEntryPress,
  renderDetails,
}: Props<T>) {
  const visible = topWithFavourite(entries, limit, (entry) => entry.code === favouriteCode);

  return (
    <View style={styles.table}>
      {visible.map((entry) => {
        const expanded = entry.code === expandedCode;
        return (
          <DriverRow
            key={entry.code}
            position={entry.position}
            code={entry.code}
            name={showNames ? entry.name : undefined}
            teamColor={entry.teamColor}
            value={entry.value}
            trailing={
              <>
                {entry.tyre ? <TyreBadge compound={entry.tyre} /> : null}
                {entry.miniSectors ? <MiniSectorStrip sectors={entry.miniSectors} /> : null}
              </>
            }
            isFavourite={entry.code === favouriteCode}
            retired={entry.retired}
            onPress={onEntryPress ? () => onEntryPress(entry) : undefined}
            expanded={renderDetails ? expanded : undefined}
            renderDetails={renderDetails ? () => renderDetails(entry) : undefined}
          />
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  table: {
    gap: spacing.sm,
  },
});
