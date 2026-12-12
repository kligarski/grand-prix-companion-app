import { Host } from "@expo/ui";
import { Button } from "@expo/ui/swift-ui";
import { buttonBorderShape, buttonStyle, controlSize, labelStyle } from "@expo/ui/swift-ui/modifiers";
import { ModalBottomSheet, type ModalDetent } from "@swmansion/react-native-bottom-sheet";
import { useIsFocused } from "expo-router";
import type { ReactNode } from "react";
import { Platform, StyleSheet, View } from "react-native";

import { SectionHeader, SheetGrabber } from "@/components/ui";
import { useBackHandler } from "@/hooks/useBackHandler";
import { createThemedStyles, radii, spacing, useTheme } from "@/theme";

const CLOSED = 0;
const OPEN = 1;

const INSET = Platform.OS === "ios" ? spacing.sm : 0;
const INSETS = { left: INSET, right: INSET, bottom: INSET };

type Props = {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  height?: "92%" | "content";
  children: ReactNode;
};

export function ModalSheet({ open, onClose, title, subtitle, height = "92%", children }: Props) {
  const styles = useStyles();
  const { colors } = useTheme();
  const focused = useIsFocused();
  const detents: ModalDetent[] = [0, { value: height, insets: INSETS }];
  useBackHandler(open, onClose);

  return (
    <ModalBottomSheet
      detents={detents}
      index={open && focused ? OPEN : CLOSED}
      onIndexChange={(index) => {
        if (index === CLOSED) onClose();
      }}
      onCloseRequest={onClose}
      lazy
      scrimColor={colors.scrim}
      scrimAccessibilityLabel={`Close ${title}`}
      surface={<View style={styles.surface} />}
      surfaceStyle={styles.surfaceShape}
    >
      <View style={styles.header}>
        <SheetGrabber />
        <SectionHeader
          title={title}
          subtitle={subtitle}
          accessory={Platform.OS === "ios" ? <CloseButton onPress={onClose} /> : undefined}
        />
      </View>
      {children}
    </ModalBottomSheet>
  );
}

function CloseButton({ onPress }: { onPress: () => void }) {
  const { scheme } = useTheme();
  return (
    <Host matchContents colorScheme={scheme}>
      <Button
        label="Close"
        systemImage="xmark"
        onPress={onPress}
        modifiers={[labelStyle("iconOnly"), buttonStyle("glass"), buttonBorderShape("circle"), controlSize("large")]}
      />
    </Host>
  );
}

const useStyles = createThemedStyles(({ colors }) => ({
  surface: {
    ...StyleSheet.absoluteFill,
    backgroundColor: colors.sheet,
  },
  surfaceShape: {
    borderCurve: "continuous",
    ...Platform.select({
      ios: { borderRadius: radii.xxl },
      default: { borderTopLeftRadius: radii.xl, borderTopRightRadius: radii.xl },
    }),
  },
  header: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.md,
  },
}));
