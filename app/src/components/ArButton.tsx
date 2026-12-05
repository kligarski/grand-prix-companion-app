import { Host } from "@expo/ui";
import { Button as SwiftUIButton, Text as SwiftUIText } from "@expo/ui/swift-ui";
import { buttonStyle, controlSize } from "@expo/ui/swift-ui/modifiers";
import { router } from "expo-router";
import { Platform, Pressable } from "react-native";

import { AppText } from "@/components/ui";
import { createThemedStyles, radii, spacing, useTheme } from "@/theme";

/** Material's button height. */
const HEIGHT = 40;

const open = () => router.push("/ar");

/**
 * Opens the track in AR. iOS: a large glass button. Android: a pill shaped like a Material tonal
 * button, drawn by hand rather than with `@expo/ui`: pressing the Compose button blanks the track
 * map's 3D view under it for a moment.
 */
export function ArButton() {
  const { scheme } = useTheme();
  const styles = useStyles();

  if (Platform.OS === "ios") {
    return (
      <Host matchContents colorScheme={scheme}>
        <SwiftUIButton onPress={open} modifiers={[buttonStyle("glass"), controlSize("large")]}>
          <SwiftUIText>AR</SwiftUIText>
        </SwiftUIButton>
      </Host>
    );
  }
  return (
    <Pressable
      onPress={open}
      accessibilityRole="button"
      accessibilityLabel="Track in AR"
      style={({ pressed }) => [styles.button, pressed && styles.pressed]}
    >
      <AppText variant="label">AR</AppText>
    </Pressable>
  );
}

const useStyles = createThemedStyles(({ colors }) => ({
  button: {
    height: HEIGHT,
    paddingHorizontal: spacing.xxl,
    borderRadius: radii.pill,
    backgroundColor: colors.fill,
    alignItems: "center",
    justifyContent: "center",
  },
  pressed: {
    opacity: 0.6,
  },
}));
