import { StyleSheet, View } from "react-native";

import { palette, spacing } from "@/theme";

export function HazardStripes() {
  return <View style={styles.stripes} />;
}

const styles = StyleSheet.create({
  stripes: {
    position: "absolute",
    top: 0,
    bottom: 0,
    left: 0,
    width: spacing.sm,
    backgroundImage: `linear-gradient(135deg, ${palette.black} 25%, transparent 25%, transparent 50%, ${palette.black} 50%, ${palette.black} 75%, transparent 75%)`,
    backgroundSize: "12px 12px",
  },
});
