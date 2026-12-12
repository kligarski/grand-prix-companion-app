import type { ReactNode } from "react";
import { StyleSheet, View, type LayoutRectangle } from "react-native";
import type { SharedTransition } from "react-native-reanimated";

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
  onEntryLayout?: (entry: T, layout: LayoutRectangle) => void;
  renderDetails?: (entry: T) => ReactNode;
  favouriteTransitionTag?: string;
  favouriteTransition?: SharedTransition;
  onFavouriteDetailsHeightChange?: (delta: number) => void;
};

export function DriverTable<T extends DriverTableEntry>({
  entries,
  favouriteCode,
  limit,
  showNames = false,
  expandedCode,
  onEntryPress,
  onEntryLayout,
  renderDetails,
  favouriteTransitionTag,
  favouriteTransition,
  onFavouriteDetailsHeightChange,
}: Props<T>) {
  const visible = topWithFavourite(entries, limit, (entry) => entry.code === favouriteCode);

  return (
    <View style={styles.table}>
      {visible.map((entry) => {
        const expanded = entry.code === expandedCode;
        const isFavourite = entry.code === favouriteCode;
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
                {entry.tyre ? <TyreBadge compound={entry.tyre} highlighted={isFavourite} /> : null}
                {entry.miniSectors ? <MiniSectorStrip sectors={entry.miniSectors} /> : null}
              </>
            }
            isFavourite={isFavourite}
            retired={entry.retired}
            onPress={onEntryPress ? () => onEntryPress(entry) : undefined}
            onLayout={onEntryLayout ? (event) => onEntryLayout(entry, event.nativeEvent.layout) : undefined}
            expanded={renderDetails ? expanded : undefined}
            renderDetails={renderDetails ? () => renderDetails(entry) : undefined}
            onDetailsHeightChange={isFavourite ? onFavouriteDetailsHeightChange : undefined}
            sharedTransitionTag={isFavourite ? favouriteTransitionTag : undefined}
            sharedTransitionStyle={isFavourite ? favouriteTransition : undefined}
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
