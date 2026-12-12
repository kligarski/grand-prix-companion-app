import { Host } from "@expo/ui";
import { HStack, Text as SwiftUIText } from "@expo/ui/swift-ui";
import { Animation, animation, contentTransition, font, foregroundStyle, frame } from "@expo/ui/swift-ui/modifiers";
import { Platform, StyleSheet, useWindowDimensions, View } from "react-native";

import { AppText, Card, RollingView } from "@/components/ui";
import { spacing, typography, useTheme } from "@/theme";

const DIGIT_WIDTH = 12;
const LINE_HEIGHT = 24;

type Props = {
  lap: number;
  totalLaps: number;
};

export function LapCard({ lap, totalLaps }: Props) {
  return (
    <Card accessible accessibilityLabel={`Lap ${lap} of ${totalLaps}`} style={styles.card}>
      <AppText variant="overline" color="link">
        Lap
      </AppText>
      <LapNumber lap={lap} totalLaps={totalLaps} />
    </Card>
  );
}

function LapNumber({ lap, totalLaps }: Props) {
  const { colors } = useTheme();
  const { fontScale } = useWindowDimensions();
  const digits = [...String(lap).padStart(String(totalLaps).length)];

  if (Platform.OS === "ios") {
    const { headline, label } = typography;
    return (
      <Host matchContents>
        <HStack
          alignment="firstTextBaseline"
          spacing={0}
          modifiers={[frame({ height: LINE_HEIGHT * fontScale }), animation(Animation.default, lap)]}
        >
          {digits.map((digit, index) => (
            <SwiftUIText
              key={index}
              modifiers={[
                font({ family: headline.fontFamily, size: headline.fontSize }),
                foregroundStyle(colors.text),
                contentTransition("numericText"),
                frame({ width: DIGIT_WIDTH * fontScale, alignment: index === 0 ? "trailing" : "leading" }),
              ]}
            >
              {digit}
            </SwiftUIText>
          ))}
          <SwiftUIText
            modifiers={[
              font({ family: label.fontFamily, size: label.fontSize }),
              foregroundStyle(colors.textSecondary),
            ]}
          >
            {`/${totalLaps}`}
          </SwiftUIText>
        </HStack>
      </Host>
    );
  }
  return (
    <View style={styles.number}>
      {digits.map((digit, index) => (
        <View key={index}>
          <AppText variant="headline" style={styles.widestDigit}>
            8
          </AppText>
          <RollingView face={digit} style={styles.cell}>
            <AppText variant="headline" style={index === 0 && styles.tens}>
              {digit}
            </AppText>
          </RollingView>
        </View>
      ))}
      <AppText variant="label" color="textSecondary">
        /{totalLaps}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    paddingVertical: spacing.md,
    gap: 0,
  },
  number: {
    flexDirection: "row",
    alignItems: "baseline",
  },
  widestDigit: {
    opacity: 0,
  },
  cell: {
    ...StyleSheet.absoluteFill,
  },
  tens: {
    textAlign: "right",
  },
});
