import { useNavigation, type ExperimentalStackNavigationProp } from "expo-router";
import { useEffect, useState } from "react";

/** In case the transition's end never arrives, e.g. a screen that opens without an animation. */
const FALLBACK_MS = 800;

/**
 * Whether the screen has finished sliding in. A screen with heavy content renders a light frame
 * first and the rest once this is true: the push waits for the screen's first render, so heavy
 * content there delays the navigation itself, and taps meanwhile count as more presses. By the end
 * of the transition the screen also has its final size, so content sized from it doesn't jump.
 */
export function useAppeared() {
  const navigation = useNavigation<ExperimentalStackNavigationProp<ReactNavigation.RootParamList>>();
  const [appeared, setAppeared] = useState(false);

  useEffect(() => {
    if (appeared) return;
    const show = () => setAppeared(true);
    const timeout = setTimeout(show, FALLBACK_MS);
    const unsubscribe = navigation.addListener("transitionEnd", ({ data }) => {
      if (!data.closing) show();
    });
    return () => {
      clearTimeout(timeout);
      unsubscribe();
    };
  }, [navigation, appeared]);

  return appeared;
}
