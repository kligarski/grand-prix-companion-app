import { Button, Host } from "@expo/ui";
import { Slider } from "@expo/ui/community/slider";
import { Button as ComposeButton, OutlinedButton, Text as ComposeText } from "@expo/ui/jetpack-compose";
import { fillMaxWidth } from "@expo/ui/jetpack-compose/modifiers";
import { Button as SwiftUIButton, Text as SwiftUIText } from "@expo/ui/swift-ui";
import { buttonStyle, controlSize, disabled as disabledModifier, frame, tint } from "@expo/ui/swift-ui/modifiers";
import { useEffect, useEffectEvent, useState } from "react";
import { Platform, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { useLive } from "@/api/LiveSessionProvider";
import { MAX_DELAY_MS } from "@/api/protocol";
import { AppText, Card } from "@/components/ui";
import { palette, spacing, useTheme } from "@/theme";

import { ModalSheet } from "./ModalSheet";

const BOTTOM_EDGES = { bottom: "maximum" } as const;
const MAX_DELAY_S = MAX_DELAY_MS / 1000;
const SEND_AFTER_MS = 300;

type Props = {
  open: boolean;
  onClose: () => void;
};

export function BroadcastSyncSheet({ open, onClose }: Props) {
  return (
    <ModalSheet
      open={open}
      onClose={onClose}
      title="Broadcast sync"
      subtitle="Match timing to your TV or stream so nothing spoils early."
      height="content"
    >
      <SyncControls />
    </ModalSheet>
  );
}

function SyncControls() {
  const { scheme, colors } = useTheme();
  const { status, live, send } = useLive();
  const [draft, setDraft] = useState<number | null>(null);
  const disabled = status !== "open" || !live;
  const delay = draft ?? Math.round((live?.delayMs ?? 0) / 1000);

  const sendDelay = useEffectEvent((seconds: number) => {
    if (!send({ type: "setDelay", delayMs: seconds * 1000 })) setDraft(null);
  });

  useEffect(() => {
    if (draft === null) return;
    const timer = setTimeout(() => sendDelay(draft), SEND_AFTER_MS);
    return () => clearTimeout(timer);
  }, [draft]);

  const nudge = (seconds: number) =>
    setDraft((current) => Math.min(MAX_DELAY_S, Math.max(0, (current ?? delay) + seconds)));

  const syncToLeader = () => {
    if (!live) return;
    setDraft(null);
    send({ type: "syncTap", leaderLap: live.state.lap });
    send({ type: "syncTap", leaderLap: live.state.lap + 1 });
  };

  return (
    <SafeAreaView edges={BOTTOM_EDGES} style={styles.content}>
      <Card variant="elevated">
        <View>
          <AppText variant="bodyStrong">Sync to the finish line</AppText>
          <AppText variant="callout" color="textSecondary">
            Tap the moment the leader starts a new lap on your stream.
          </AppText>
        </View>
        <WideButton label="Leader crossed the line" disabled={disabled} onPress={syncToLeader} />
      </Card>
      <Card variant="elevated">
        <View style={styles.row}>
          <AppText variant="bodyStrong" style={styles.fill}>
            Your delay
          </AppText>
          <AppText variant="headline" tabular>
            {delay > 0 ? `+${delay} s` : "Live"}
          </AppText>
        </View>
        <View style={styles.row}>
          <Host matchContents colorScheme={scheme} seedColor={colors.link}>
            <Button label="−1 s" variant="outlined" disabled={disabled} onPress={() => nudge(-1)} />
          </Host>
          <Slider
            value={delay}
            minimumValue={0}
            maximumValue={MAX_DELAY_S}
            disabled={disabled}
            onValueChange={(value) => setDraft(Math.round(value))}
            accessibilityLabel="Delay in seconds"
            minimumTrackTintColor={colors.link}
            maximumTrackTintColor={colors.border}
            thumbTintColor={colors.link}
            style={styles.fill}
          />
          <Host matchContents colorScheme={scheme} seedColor={colors.link}>
            <Button label="+1 s" variant="outlined" disabled={disabled} onPress={() => nudge(1)} />
          </Host>
        </View>
      </Card>
      <WideButton label="Back to live" secondary disabled={disabled || delay === 0} onPress={() => setDraft(0)} />
    </SafeAreaView>
  );
}

type WideButtonProps = {
  label: string;
  onPress: () => void;
  disabled: boolean;
  secondary?: boolean;
};

function WideButton({ label, onPress, disabled, secondary = false }: WideButtonProps) {
  const { scheme, colors } = useTheme();
  const AndroidButton = secondary ? OutlinedButton : ComposeButton;

  return (
    <Host matchContents={{ vertical: true }} colorScheme={scheme} ignoreSafeArea="all">
      {Platform.OS === "ios" ? (
        <SwiftUIButton
          onPress={onPress}
          modifiers={[
            buttonStyle(secondary ? "bordered" : "borderedProminent"),
            controlSize("large"),
            tint(secondary ? colors.text : palette.brand),
            disabledModifier(disabled),
          ]}
        >
          <SwiftUIText modifiers={[frame({ maxWidth: Infinity })]}>{label}</SwiftUIText>
        </SwiftUIButton>
      ) : (
        <AndroidButton
          onClick={onPress}
          enabled={!disabled}
          colors={
            secondary ? { contentColor: colors.text } : { containerColor: palette.brand, contentColor: palette.white }
          }
          modifiers={[fillMaxWidth()]}
        >
          <ComposeText>{label}</ComposeText>
        </AndroidButton>
      )}
    </Host>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.lg,
    gap: spacing.md,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
  },
  fill: {
    flex: 1,
  },
});
