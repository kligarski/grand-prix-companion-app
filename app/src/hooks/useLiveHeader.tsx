import ScheduleIcon from "@expo/material-symbols/schedule.xml";
import StarShineIcon from "@expo/material-symbols/star_shine.xml";
import { Host } from "@expo/ui";
import { Icon, IconButton, OutlinedButton, Shape, Spacer, Text } from "@expo/ui/jetpack-compose";
import { width } from "@expo/ui/jetpack-compose/modifiers";
import { Button, Label } from "@expo/ui/swift-ui";
import { buttonStyle, contentShape, font, frame, padding, shapes } from "@expo/ui/swift-ui/modifiers";
import { useNavigation, type ExperimentalStackNavigationProp } from "expo-router";
import { useLayoutEffect } from "react";
import { Platform, StyleSheet, View } from "react-native";

import { AppText } from "@/components/ui";
import { fonts, radii, spacing, typography, useTheme } from "@/theme";
import { formatDelay } from "@/utils/formatDelay";

const ICON_SIZE = 18;
const TITLE_MAX_WIDTH = 176;
const BAR_BUTTON_HEIGHT = 44;
const BUTTON_PADDING = { start: spacing.md, end: spacing.md };
const BUTTON_CORNERS = { topStart: radii.md, topEnd: radii.md, bottomStart: radii.md, bottomEnd: radii.md };

type Options = {
  title: string;
  subtitle: string | undefined;
  delay: number;
  onSync: () => void;
  onAsk: () => void;
};

function Title({ title, subtitle }: Pick<Options, "title" | "subtitle">) {
  return (
    <View style={styles.title}>
      <AppText variant="headline" numberOfLines={1} accessibilityRole="header">
        {title}
      </AppText>
      <AppText variant="footnote" color="textSecondary" numberOfLines={1}>
        {subtitle}
      </AppText>
    </View>
  );
}

function SyncButton({ delay, onSync }: Pick<Options, "delay" | "onSync">) {
  const { scheme, colors } = useTheme();
  const label = delay > 0 ? `+${formatDelay(delay)}` : "Sync";

  return (
    <Host matchContents colorScheme={scheme}>
      {Platform.OS === "ios" ? (
        <Button onPress={onSync} modifiers={[buttonStyle("plain")]}>
          <Label
            title={label}
            systemImage="clock"
            modifiers={[
              font({ size: typography.body.fontSize, weight: "semibold" }),
              padding({ horizontal: spacing.md }),
              frame({ height: BAR_BUTTON_HEIGHT }),
              contentShape(shapes.rectangle()),
            ]}
          />
        </Button>
      ) : (
        <OutlinedButton
          onClick={onSync}
          colors={{ contentColor: colors.text }}
          contentPadding={BUTTON_PADDING}
          shape={Shape.RoundedCorner({ cornerRadii: BUTTON_CORNERS })}
        >
          <Icon source={ScheduleIcon} size={ICON_SIZE} />
          <Spacer modifiers={[width(spacing.sm)]} />
          <Text>{label}</Text>
        </OutlinedButton>
      )}
    </Host>
  );
}

/** Android only: iOS gets a plain bar item with an SF Symbol. */
function AskButton({ onAsk }: Pick<Options, "onAsk">) {
  const { scheme } = useTheme();
  return (
    <Host matchContents colorScheme={scheme}>
      <IconButton onClick={onAsk}>
        <Icon source={StarShineIcon} contentDescription="Ask the race assistant" />
      </IconButton>
    </Host>
  );
}

export function useLiveHeader({ title, subtitle, delay, onSync, onAsk }: Options) {
  const navigation = useNavigation<ExperimentalStackNavigationProp<ReactNavigation.RootParamList>>();
  const { colors } = useTheme();

  useLayoutEffect(() => {
    const name = title.toUpperCase();
    const syncButton = () => <SyncButton delay={delay} onSync={onSync} />;
    const androidButtons = () => (
      <View style={styles.androidButtons}>
        <SyncButton delay={delay} onSync={onSync} />
        <AskButton onAsk={onAsk} />
      </View>
    );

    navigation.setOptions({
      unstable_headerConfig: {
        ios: {
          leadingItems: [
            {
              id: "title",
              type: "item",
              hidesSharedBackground: true,
              render: () => <Title title={name} subtitle={subtitle} />,
            },
          ],
          // Placed from the trailing edge: Ask at the edge, Sync before it.
          trailingItems: [
            { id: "ask", type: "item", title: "Ask", icon: { type: "sfSymbol", name: "sparkles" }, onPress: onAsk },
            // On iOS 26 this splits the shared glass bubble in two.
            { id: "ask-sync-spacer", type: "spacer", sizing: "fixed", width: spacing.sm },
            { id: "sync", type: "item", render: syncButton },
          ],
        },
        ...(Platform.OS === "android" && { title: name, subtitle }),
        android: {
          type: "small",
          backgroundColor: colors.background,
          scrolledBackgroundColor: colors.background,
          titleFontFamily: fonts.display,
          titleFontWeight: "700",
          titleFontSize: typography.title.fontSize,
          subtitleColor: colors.textSecondary,
          subtitleFontWeight: "400",
          trailingSubview: { render: androidButtons },
        },
      },
    });
  }, [navigation, title, subtitle, delay, onSync, onAsk, colors]);
}

const styles = StyleSheet.create({
  title: {
    maxWidth: TITLE_MAX_WIDTH,
  },
  androidButtons: {
    flexDirection: "row",
    alignItems: "center",
  },
});
