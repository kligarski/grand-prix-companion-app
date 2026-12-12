import { StyleSheet, View, type ViewProps } from "react-native";
import Animated, {
  Easing,
  LayoutAnimationConfig,
  withTiming,
  type EntryAnimationsValues,
  type ExitAnimationsValues,
} from "react-native-reanimated";

const ROLL_MS = 600;
const PERSPECTIVE = 800;

function roll(height: number, fromDegrees: number, toDegrees: number) {
  "worklet";
  const turn = Easing.inOut(Easing.cubic);
  const offset = (degrees: number) => (-height / 2) * Math.sin((degrees * Math.PI) / 180);
  const [from, to] = [offset(fromDegrees), offset(toDegrees)];
  const alongDrum = (t: number) => (offset(fromDegrees + (toDegrees - fromDegrees) * turn(t)) - from) / (to - from);
  return {
    initialValues: {
      transform: [{ perspective: PERSPECTIVE }, { translateY: from }, { rotateX: `${fromDegrees}deg` }],
    },
    animations: {
      transform: [
        { perspective: withTiming(PERSPECTIVE, { duration: ROLL_MS }) },
        { translateY: withTiming(to, { duration: ROLL_MS, easing: alongDrum }) },
        { rotateX: withTiming(`${toDegrees}deg`, { duration: ROLL_MS, easing: turn }) },
      ],
    },
  };
}

function rollIn({ targetHeight }: EntryAnimationsValues) {
  "worklet";
  return roll(targetHeight, 90, 0);
}

function rollOut({ currentHeight }: ExitAnimationsValues) {
  "worklet";
  return roll(currentHeight, 0, -90);
}

type Props = ViewProps & {
  face: string | number;
};

export function RollingView({ face, children, ...rest }: Props) {
  return (
    <View collapsable={false} {...rest}>
      <LayoutAnimationConfig skipEntering skipExiting>
        <Animated.View key={face} entering={rollIn} exiting={rollOut} style={styles.face}>
          {children}
        </Animated.View>
      </LayoutAnimationConfig>
    </View>
  );
}

const styles = StyleSheet.create({
  face: {
    flexGrow: 1,
  },
});
