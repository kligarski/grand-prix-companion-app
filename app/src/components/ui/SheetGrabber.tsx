import { View } from "react-native";

import { createThemedStyles, radii, spacing } from "@/theme";

export function SheetGrabber() {
  const styles = useStyles();
  return <View style={styles.grabber} />;
}

const useStyles = createThemedStyles(({ colors }) => ({
  grabber: {
    alignSelf: "center",
    width: 36,
    height: 5,
    marginTop: spacing.sm,
    marginBottom: spacing.md,
    borderRadius: radii.pill,
    backgroundColor: colors.border,
  },
}));
