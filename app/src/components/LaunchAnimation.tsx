import { Image } from "expo-image";
import { useEffect, useState } from "react";
import { StyleSheet, useWindowDimensions, View } from "react-native";
import Animated, {
  interpolate,
  useAnimatedStyle,
  useDerivedValue,
  useSharedValue,
  withDelay,
  withTiming,
  type SharedValue,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";

import { createThemedStyles, useTheme } from "@/theme";

import { AppText } from "./ui";

const START_DELAY_MS = 350;
const DRIVE_MS = 1000;

const WIDTH = 390;
const HEIGHT = 403;
const CARS_HEIGHT = 217;
const EDGE_TOP = 113;
const TITLE_ABOVE_CENTER = 160;

const CARS = {
  light: require("../../assets/images/splash-cars-light.png"),
  dark: require("../../assets/images/splash-cars-dark.png"),
};

const percent = (part: number) => `${(100 * part) / HEIGHT}%` as const;

const lane = (index: number, titleCut: number, lag: number) => ({
  titleCut,
  lag,
  styles: StyleSheet.create({
    title: {
      position: "absolute",
      top: "-300%",
      bottom: percent(HEIGHT - titleCut),
      left: `${20 * index}%`,
      width: "20%",
      overflow: "hidden",
    },
    car: { position: "absolute", top: 0, bottom: 0, left: `${20 * index}%`, width: "20%", overflow: "hidden" },
    content: { width: "500%", left: `${-100 * index}%` },
  }),
});

const LANES = [lane(0, 202, 26), lane(1, 148, -14), lane(2, 118, 0), lane(3, 148, 18), lane(4, 202, -10)];

function accelerate(t: number) {
  "worklet";
  return 0.42 * t + 0.58 * t * t;
}

type LaneProps = (typeof LANES)[number] & {
  progress: SharedValue<number>;
  top: SharedValue<number>;
};

function Lane({ titleCut, lag, styles: laneStyles, progress, top }: LaneProps) {
  const styles = useStyles();
  const { scheme } = useTheme();
  const { width, height } = useWindowDimensions();
  const scale = width / WIDTH;

  const titleStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: height / 2 - TITLE_ABOVE_CENTER - top.value - titleCut * scale }],
  }));
  const carStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: lag * scale * (1 - progress.value) ** 2 }],
  }));

  return (
    <>
      <View style={laneStyles.title}>
        <Animated.View style={[styles.title, laneStyles.content, titleStyle]}>
          <AppText variant="splash" allowFontScaling={false}>
            Grand Prix
          </AppText>
          <AppText variant="splash" allowFontScaling={false} color={scheme === "dark" ? "link" : "primary"}>
            Companion
          </AppText>
        </Animated.View>
      </View>
      <View style={laneStyles.car}>
        <Animated.View style={[laneStyles.content, carStyle]}>
          <Image source={CARS[scheme]} style={styles.cars} />
        </Animated.View>
      </View>
    </>
  );
}

export function LaunchAnimation() {
  const styles = useStyles();
  const { colors } = useTheme();
  const { width, height } = useWindowDimensions();
  const [finished, setFinished] = useState(false);
  const progress = useSharedValue(0);
  const top = useDerivedValue(() => interpolate(progress.value, [0, 1], [height, (-HEIGHT * width) / WIDTH]));

  useEffect(() => {
    progress.set(
      withDelay(
        START_DELAY_MS,
        withTiming(1, { duration: DRIVE_MS, easing: accelerate }, () => scheduleOnRN(setFinished, true)),
      ),
    );
  }, [progress]);

  const driveStyle = useAnimatedStyle(() => ({ transform: [{ translateY: top.value }] }));

  if (finished) return null;

  return (
    <View aria-hidden style={styles.screen}>
      <Animated.View style={[styles.drive, driveStyle]}>
        <View style={styles.cover} />
        <Image source={require("../../assets/images/splash-edge.png")} tintColor={colors.background} style={styles.edge} />
        {LANES.map((props, index) => (
          <Lane key={index} {...props} progress={progress} top={top} />
        ))}
      </Animated.View>
    </View>
  );
}

const useStyles = createThemedStyles(({ colors }) => ({
  screen: { ...StyleSheet.absoluteFill, overflow: "hidden", pointerEvents: "none" },
  drive: { width: "100%", aspectRatio: WIDTH / HEIGHT },
  cover: {
    position: "absolute",
    top: "-300%",
    bottom: percent(HEIGHT - EDGE_TOP),
    left: 0,
    right: 0,
    backgroundColor: colors.background,
  },
  edge: { position: "absolute", top: percent(EDGE_TOP), bottom: 0, left: 0, right: 0 },
  title: { position: "absolute", bottom: 0, alignItems: "center" },
  cars: { width: "100%", aspectRatio: WIDTH / CARS_HEIGHT },
}));
