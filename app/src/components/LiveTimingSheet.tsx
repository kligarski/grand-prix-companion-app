import {
  BottomSheet,
  type Detent,
  type PositionChangeEventData,
  type ScrollCoordination,
} from "@swmansion/react-native-bottom-sheet";
import { useEffect, useRef, useState } from "react";
import {
  Platform,
  Pressable,
  StyleSheet,
  View,
  type LayoutChangeEvent,
  type LayoutRectangle,
  type NativeSyntheticEvent,
} from "react-native";
import Animated, {
  Easing,
  SharedTransition,
  SharedTransitionBoundary,
  scrollTo,
  useAnimatedReaction,
  useAnimatedRef,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useDerivedValue,
  useEvent,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { SafeAreaView, type Edges } from "react-native-safe-area-context";
import { scheduleOnRN } from "react-native-worklets";

import type { TimingEntry } from "@/api/timing";
import { DriverTable, PinnedDriverRow, SectionHeader, TimingDetails } from "@/components/ui";
import { createThemedStyles, radii, spacing } from "@/theme";

// Collapsed leaves the top of the screen for widgets and the track map; expanded fills the screen.
// Hidden makes room for the whole map; only the screen can hide the sheet, dragging never goes there.
// No `'content'` detent and no `lazy` (a known iOS crash with that pair).
/** How much of the screen the collapsed sheet covers. */
export const COLLAPSED_SHEET_HEIGHT = 0.5;
const DETENTS: Detent[] = [{ value: 0, programmatic: true }, `${COLLAPSED_SHEET_HEIGHT * 100}%`, "100%"];
const HIDDEN = 0;
const COLLAPSED = 1;
const EXPANDED = 2;

const SCROLL_COORDINATION: ScrollCoordination = { expand: "none", collapse: "initial" };

// The list's end sits at the bottom of the screen when expanded, so its last row needs the home
// indicator's (iOS) or the navigation bar's (Android edge to edge) height below it.
const BOTTOM_EDGES = ["bottom"] as const;
const FOOTER_EDGES: Edges = { bottom: "maximum" };

const NO_FRAME = { y: 0, height: 0 };

const FAVOURITE_TAG = Platform.OS === "ios" ? "favourite-driver" : undefined;
const FAVOURITE_TRANSITION = SharedTransition.duration(350)
  .easing(Easing.out(Easing.cubic))
  .fadeContent({
    fadeOut: { end: 0.4 },
    fadeIn: { duration: 150 },
  });

const PILL_FADE = { duration: 200 };

const GRABBER = { width: 36, height: 5 };
/** Grey rows the size of the real ones, until those render: enough to fill the collapsed sheet. */
const PLACEHOLDER_ROWS = Array.from({ length: 10 }, (_, index) => index);
const ROW_HEIGHT = 40;

type PinnedEdge = "top" | "bottom";

type Props = {
  entries: readonly TimingEntry[];
  favouriteCode?: string;
  /** Moves the sheet out of the way; it comes back collapsed. */
  hidden?: boolean;
  /** Shows grey rows instead of `entries`, which are many and slow to render the first time. */
  placeholder?: boolean;
};

/**
 * The live timing list in an inline bottom sheet. Drag it or tap the grabber to expand or collapse.
 * The list scrolls at both heights; a drag down that starts at the top of the expanded list collapses it.
 */
export function LiveTimingSheet({ entries, favouriteCode, hidden = false, placeholder = false }: Props) {
  const styles = useStyles();
  const [index, setIndex] = useState(COLLAPSED);
  const [expandedCode, setExpandedCode] = useState<string>();
  const [pinned, setPinned] = useState(false);
  const listRef = useAnimatedRef<Animated.ScrollView>();
  const rowFrames = useRef(new Map<string, LayoutRectangle>());
  const contentHeight = useRef(0);
  const expanded = index === EXPANDED;
  const favourite = entries.find((entry) => entry.code === favouriteCode);
  const hasFavourite = favourite !== undefined;

  const sheetPosition = useSharedValue(0);
  const list = useSharedValue(NO_FRAME);
  const tableY = useSharedValue(0);
  const favouriteRow = useSharedValue(NO_FRAME);
  const footerHeight = useSharedValue(0);
  const scrollY = useSharedValue(0);
  const pinnedEdge = useSharedValue<PinnedEdge | undefined>(undefined);
  const decelerating = useSharedValue(false);

  const trackPosition = useEvent<NativeSyntheticEvent<PositionChangeEventData>>(
    (event) => {
      "worklet";
      const { y, height } = list.value;
      sheetPosition.value = Math.max(event.position, (y + height) * COLLAPSED_SHEET_HEIGHT);
    },
    ["onPositionChange"],
  );

  const collapseFavourite = () => setExpandedCode((current) => (current === favouriteCode ? undefined : current));

  const trackScroll = useAnimatedScrollHandler({
    onScroll: (event) => {
      scrollY.value = event.contentOffset.y;
    },
    onMomentumBegin: () => {
      decelerating.value = true;
    },
    onMomentumEnd: () => {
      decelerating.value = false;
      if (pinnedEdge.value === "top") scheduleOnRN(collapseFavourite);
    },
  });

  const keepListStill = (delta: number) => {
    "worklet";
    if (delta < 0 && pinnedEdge.value === "top") scrollTo(listRef, 0, scrollY.value + delta, false);
  };

  const offscreen = useDerivedValue(() => Math.max(0, list.value.y + list.value.height - sheetPosition.value));

  const pinTo = (edge: PinnedEdge | undefined, collapse: boolean) => {
    setPinned(edge !== undefined);
    if (collapse) collapseFavourite();
  };

  useAnimatedReaction(
    (): PinnedEdge | undefined => {
      const { y, height } = favouriteRow.value;
      if (height === 0) return undefined;
      const visibleHeight = Math.min(list.value.height, sheetPosition.value - list.value.y);
      const top = tableY.value + y - scrollY.value;
      if (top >= visibleHeight) return "bottom";
      if (top + height <= 0) return "top";
      return undefined;
    },
    (edge, previous) => {
      if (edge === previous) return;
      pinnedEdge.value = edge;
      scheduleOnRN(pinTo, edge, edge === "bottom" || (edge === "top" && !decelerating.value));
    },
  );

  useEffect(() => {
    favouriteRow.set((favouriteCode && rowFrames.current.get(favouriteCode)) || NO_FRAME);
  }, [favouriteCode, favouriteRow]);

  useEffect(() => {
    if (!hasFavourite) footerHeight.set(0);
  }, [hasFavourite, footerHeight]);

  const listEndSpace = useAnimatedStyle(() => ({ height: offscreen.value + footerHeight.value }));
  const footerPlacement = useAnimatedStyle(() => ({ transform: [{ translateY: -offscreen.value }] }));

  const pillFade = useAnimatedStyle(() => ({ opacity: withTiming(pinned ? 1 : 0, PILL_FADE) }));

  const measureList = (event: LayoutChangeEvent) => {
    const { y, height } = event.nativeEvent.layout;
    list.set({ y, height });
  };

  const measureTable = (event: LayoutChangeEvent) => {
    tableY.set(event.nativeEvent.layout.y);
  };

  const measureRow = (entry: TimingEntry, layout: LayoutRectangle) => {
    rowFrames.current.set(entry.code, layout);
    if (entry.code === favouriteCode) favouriteRow.set({ y: layout.y, height: layout.height });
  };

  const measureFooter = (event: LayoutChangeEvent) => {
    footerHeight.set(event.nativeEvent.layout.height);
  };

  const showFavourite = () => {
    if (!favourite) return;
    const row = favouriteRow.get();
    const collapsing = expandedCode === undefined ? undefined : rowFrames.current.get(expandedCode);
    const shift =
      collapsing && expandedCode !== favourite.code && collapsing.y < row.y ? collapsing.height - row.height : 0;
    setExpandedCode(favourite.code);
    const top = tableY.get() + row.y - shift - spacing.sm;
    const end = contentHeight.current - list.get().height;
    listRef.current?.scrollTo({ y: Math.max(0, Math.min(top, end)) });
  };

  // Collapsing goes back to the top of the order, so the collapsed sheet shows the leaders rather than
  // wherever the expanded list was scrolled to.
  const changeIndex = (next: number) => {
    setIndex(next);
    if (next === COLLAPSED) listRef.current?.scrollTo({ y: 0 });
  };

  const toggleEntry = (entry: TimingEntry) =>
    setExpandedCode((current) => (current === entry.code ? undefined : entry.code));

  return (
    <BottomSheet
      detents={DETENTS}
      index={hidden ? HIDDEN : index}
      onIndexChange={changeIndex}
      scrollCoordination={SCROLL_COORDINATION}
      wrapNativeView={Animated.createAnimatedComponent}
      onPositionChange={trackPosition}
      surface={<View style={styles.surface} />}
      surfaceStyle={styles.surfaceShape}
    >
      {/* The grabber and the header are one toggle, so the tap target spans the sheet's top edge. */}
      <Pressable
        onPress={() => changeIndex(expanded ? COLLAPSED : EXPANDED)}
        accessibilityRole="button"
        accessibilityLabel="Timing"
        accessibilityHint={expanded ? "Collapses the timing list" : "Expands the timing list"}
        accessibilityState={{ expanded }}
        style={styles.toggle}
      >
        <View style={styles.grabberArea}>
          <View style={styles.grabber} />
        </View>
        <SectionHeader title="Timing" subtitle="Interval to car ahead" />
      </Pressable>
      <View onLayout={measureList} style={styles.listArea}>
        <Animated.ScrollView
          ref={listRef}
          onScroll={trackScroll}
          onContentSizeChange={(_, height) => {
            contentHeight.current = height;
          }}
          scrollEventThrottle={16}
          contentContainerStyle={styles.listContent}
        >
          <SafeAreaView edges={BOTTOM_EDGES} onLayout={measureTable}>
            <SharedTransitionBoundary isActive={!pinned}>
              {placeholder ? (
                <View style={styles.placeholder} accessible accessibilityLabel="Loading timing">
                  {PLACEHOLDER_ROWS.map((row) => (
                    <View key={row} style={styles.placeholderRow} />
                  ))}
                </View>
              ) : (
                <DriverTable
                  entries={entries}
                  favouriteCode={favouriteCode}
                  expandedCode={expandedCode}
                  onEntryPress={toggleEntry}
                  onEntryLayout={measureRow}
                  renderDetails={(entry) => (
                    <TimingDetails {...entry.details} highlighted={entry.code === favouriteCode} />
                  )}
                  favouriteTransitionTag={FAVOURITE_TAG}
                  favouriteTransition={FAVOURITE_TRANSITION}
                  onFavouriteDetailsHeightChange={keepListStill}
                />
              )}
            </SharedTransitionBoundary>
          </SafeAreaView>
          <Animated.View style={listEndSpace} />
        </Animated.ScrollView>
        {favourite ? (
          <Animated.View
            accessibilityElementsHidden={!pinned}
            importantForAccessibility={pinned ? "auto" : "no-hide-descendants"}
            style={[styles.footer, footerPlacement, !pinned && styles.footerHidden]}
          >
            <SafeAreaView edges={FOOTER_EDGES} style={styles.footerInset}>
              <SharedTransitionBoundary isActive={pinned}>
                <Animated.View
                  sharedTransitionTag={FAVOURITE_TAG}
                  sharedTransitionStyle={FAVOURITE_TRANSITION}
                  style={[styles.pill, FAVOURITE_TAG ? !pinned && styles.pillHidden : pillFade]}
                >
                  <PinnedDriverRow
                    position={favourite.position}
                    code={favourite.code}
                    name={favourite.name}
                    teamColor={favourite.teamColor}
                    value={favourite.value}
                    tyre={favourite.tyre}
                    tyreLaps={favourite.tyreLaps}
                    retired={favourite.retired}
                    onPress={showFavourite}
                    onLayout={measureFooter}
                  />
                </Animated.View>
              </SharedTransitionBoundary>
            </SafeAreaView>
          </Animated.View>
        ) : null}
      </View>
    </BottomSheet>
  );
}

const useStyles = createThemedStyles(({ colors }) => ({
  surface: {
    ...StyleSheet.absoluteFill,
    backgroundColor: colors.sheet,
  },
  surfaceShape: {
    borderTopLeftRadius: radii.xl,
    borderTopRightRadius: radii.xl,
    borderCurve: "continuous",
    // `boxShadow` only, on both platforms: the library draws it on iOS and on Android API 28+, where
    // it casts upwards like the iOS shadow. An Android `elevation` shadow falls mostly below the card,
    // so it barely shows above the sheet, and adding it on top of `boxShadow` drew two shadows.
    // Android below API 28 gets no shadow; the sheet's colour still sets it apart from the screen.
    boxShadow: `0 -4px 16px ${colors.sheetShadow}`,
  },
  toggle: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.md,
  },
  grabberArea: {
    alignItems: "center",
    paddingTop: spacing.sm,
    paddingBottom: spacing.md,
  },
  grabber: {
    width: GRABBER.width,
    height: GRABBER.height,
    borderRadius: radii.pill,
    backgroundColor: colors.border,
  },
  listArea: {
    flex: 1,
    overflow: "hidden",
  },
  footer: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: spacing.sm,
    pointerEvents: "box-none",
  },
  footerHidden: {
    pointerEvents: "none",
  },
  footerInset: {
    paddingBottom: spacing.sm,
    pointerEvents: "box-none",
  },
  pill: {
    borderRadius: radii.lg,
    borderCurve: "continuous",
    overflow: "hidden",
    backgroundColor: colors.highlight,
    boxShadow: `0 4px 16px ${colors.floatingShadow}`,
  },
  pillHidden: {
    opacity: 0,
  },
  // The same gap, shape and colour as `DriverTable` rows, so swapping them moves nothing.
  placeholder: {
    gap: spacing.sm,
  },
  placeholderRow: {
    height: ROW_HEIGHT,
    borderRadius: radii.md,
    backgroundColor: colors.surfaceElevated,
  },
  listContent: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.lg,
  },
}));
