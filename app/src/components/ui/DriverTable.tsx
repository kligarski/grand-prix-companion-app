import { memo, type ReactNode } from "react";
import { StyleSheet, View, type LayoutRectangle } from "react-native";
import Animated, {
  Easing,
  useSharedValue,
  withTiming,
  type LayoutAnimationFunction,
  type SharedTransition,
} from "react-native-reanimated";

import { spacing } from "@/theme";

import { DriverRow } from "./DriverRow";
import { MiniSectorStrip, type MiniSectorStatus } from "./MiniSectorStrip";
import { topWithFavourite } from "./topWithFavourite";
import { TyreBadge, type TyreCompound } from "./TyreBadge";

const REORDER_MS = 500;
const RESIZE_FRAME_MS = 100;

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
  renderDetails?: (entry: T, isFavourite: boolean) => ReactNode;
  animateOrder?: boolean;
  favouriteTransitionTag?: string;
  favouriteTransition?: SharedTransition;
  onFavouriteDetailsHeightChange?: (delta: number) => void;
};

type RowProps<T extends DriverTableEntry> = Pick<
  Props<T>,
  "onEntryPress" | "onEntryLayout" | "renderDetails" | "showNames"
> & {
  entry: T;
  isFavourite: boolean;
  expanded: boolean;
  zIndex: number;
  layout?: LayoutAnimationFunction;
  onDetailsHeightChange: (delta: number) => void;
  sharedTransitionTag?: string;
  sharedTransitionStyle?: SharedTransition;
};

function Row<T extends DriverTableEntry>({
  entry,
  isFavourite,
  expanded,
  showNames,
  onEntryPress,
  onEntryLayout,
  renderDetails,
  zIndex,
  layout,
  ...rest
}: RowProps<T>) {
  return (
    <Animated.View
      layout={layout}
      style={{ zIndex }}
      onLayout={onEntryLayout ? (event) => onEntryLayout(entry, event.nativeEvent.layout) : undefined}
    >
      <DriverRow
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
        expanded={renderDetails ? expanded : undefined}
        renderDetails={renderDetails ? () => renderDetails(entry, isFavourite) : undefined}
        {...rest}
      />
    </Animated.View>
  );
}

const MemoRow = memo(Row) as typeof Row;

export function DriverTable<T extends DriverTableEntry>({
  entries,
  favouriteCode,
  limit,
  showNames = false,
  expandedCode,
  onEntryPress,
  onEntryLayout,
  renderDetails,
  animateOrder = false,
  favouriteTransitionTag,
  favouriteTransition,
  onFavouriteDetailsHeightChange,
}: Props<T>) {
  const visible = topWithFavourite(entries, limit, (entry) => entry.code === favouriteCode);
  const resizedAt = useSharedValue(0);

  const trackResize = () => {
    "worklet";
    resizedAt.value = performance.now();
  };

  const trackFavouriteResize = (delta: number) => {
    "worklet";
    trackResize();
    onFavouriteDetailsHeightChange?.(delta);
  };

  const reorder: LayoutAnimationFunction = (values) => {
    "worklet";
    const resizing = performance.now() - resizedAt.value < RESIZE_FRAME_MS;
    return {
      initialValues: {
        originX: values.targetOriginX,
        originY: resizing ? values.targetOriginY : values.currentOriginY,
        width: values.targetWidth,
        height: values.targetHeight,
      },
      animations: {
        originY: withTiming(values.targetOriginY, {
          duration: resizing ? 0 : REORDER_MS,
          easing: Easing.inOut(Easing.cubic),
        }),
      },
    };
  };

  return (
    <View style={styles.table}>
      {visible.map((entry, index) => {
        const isFavourite = entry.code === favouriteCode;
        return (
          <MemoRow
            key={entry.code}
            entry={entry}
            isFavourite={isFavourite}
            expanded={entry.code === expandedCode}
            zIndex={visible.length - index}
            showNames={showNames}
            onEntryPress={onEntryPress}
            onEntryLayout={onEntryLayout}
            renderDetails={renderDetails}
            layout={animateOrder ? reorder : undefined}
            onDetailsHeightChange={isFavourite ? trackFavouriteResize : trackResize}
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
