import Animated, { FadeIn, FadeOut, LayoutAnimationConfig } from "react-native-reanimated";

import { AppText, type AppTextProps } from "./AppText";

const FADE_OUT = FadeOut.duration(150);
const FADE_IN = FadeIn.duration(250).delay(150);

type Props = AppTextProps & {
  text: string | undefined;
};

export function FadingText({ text, children, ...rest }: Props) {
  return (
    <LayoutAnimationConfig skipEntering skipExiting>
      {text ? (
        <Animated.View key={text} entering={FADE_IN} exiting={FADE_OUT}>
          <AppText {...rest}>{children ?? text}</AppText>
        </Animated.View>
      ) : null}
    </LayoutAnimationConfig>
  );
}
