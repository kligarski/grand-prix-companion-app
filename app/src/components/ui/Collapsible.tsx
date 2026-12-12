import { useEffect, useState, type ReactNode } from "react";
import { StyleSheet, type LayoutChangeEvent } from "react-native";
import Animated, {
  Easing,
  useAnimatedReaction,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
  type SharedValue,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";

export type CollapsibleState = {
  progress: SharedValue<number>;
  mounted: boolean;
};

type Props = {
  state: CollapsibleState;
  render: () => ReactNode;
  onHeightChange?: (delta: number) => void;
};

const TIMING = { duration: 280, easing: Easing.out(Easing.cubic) };

export function useCollapsible(expanded: boolean): CollapsibleState {
  const [mounted, setMounted] = useState(expanded);
  const progress = useSharedValue(expanded ? 1 : 0);

  if (expanded && !mounted) setMounted(true);

  useEffect(() => {
    progress.value = withTiming(expanded ? 1 : 0, TIMING, (finished) => {
      if (finished && !expanded) scheduleOnRN(setMounted, false);
    });
  }, [expanded, progress]);

  return { progress, mounted };
}

export function Collapsible({ state: { progress, mounted }, render, onHeightChange }: Props) {
  const contentHeight = useSharedValue(0);

  useAnimatedReaction(
    () => contentHeight.value * progress.value,
    (height, previous) => {
      if (onHeightChange && previous !== null && height !== previous) onHeightChange(height - previous);
    },
  );

  const clipStyle = useAnimatedStyle(() => ({ height: contentHeight.value * progress.value }));
  const contentStyle = useAnimatedStyle(() => ({ opacity: progress.value }));

  const measure = (event: LayoutChangeEvent) => {
    contentHeight.value = event.nativeEvent.layout.height;
  };

  return (
    <Animated.View style={[styles.clip, clipStyle]}>
      <Animated.View onLayout={measure} style={[styles.content, contentStyle]}>
        {mounted ? render() : null}
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  clip: {
    overflow: "hidden",
  },
  content: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
  },
});
