import { Host, Switch } from "@expo/ui";
import { Switch as NativeSwitch, Platform, StyleSheet, View } from "react-native";

import { AppText } from "@/components/ui";
import { usePreferences } from "@/preferences/PreferencesProvider";
import { spacing, useTheme } from "@/theme";

/**
 * The dashboard header's Spoilers switch.
 *
 * It reads the preference itself instead of taking it from the screen. Header items get the screen's values
 * through `setOptions`, one commit late, and React Native's switch takes a `value` that is still the old one
 * right after a tap as a rejected change: it flips back, and the next tap does nothing.
 *
 * iOS: a UIKit switch, not the SwiftUI one. A SwiftUI toggle in a header item is drawn with its knob at
 * the other end while the dashboard comes back into view (until the back transition ends), and UIKit's
 * switch isn't. The label is hidden from VoiceOver, which reads the switch by its accessibility label.
 */
export function SpoilersSwitch() {
  const { scheme } = useTheme();
  const { showSpoilers, setShowSpoilers } = usePreferences();

  if (Platform.OS === "ios") {
    return (
      <View style={[styles.container, styles.containerIos]}>
        <AppText variant="body" accessibilityElementsHidden>
          Spoilers
        </AppText>
        <NativeSwitch accessibilityLabel="Spoilers" value={showSpoilers} onValueChange={setShowSpoilers} />
      </View>
    );
  }
  return (
    <View style={styles.container}>
      <Host matchContents colorScheme={scheme}>
        <Switch label="Spoilers" value={showSpoilers} onValueChange={setShowSpoilers} />
      </Host>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: spacing.md,
  },
  containerIos: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
});
