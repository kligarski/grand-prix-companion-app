import { Button, Host } from "@expo/ui";
import { Button as ComposeButton, OutlinedButton, Text as ComposeText } from "@expo/ui/jetpack-compose";
import { fillMaxWidth, semantics } from "@expo/ui/jetpack-compose/modifiers";
import { Button as SwiftUIButton, Text as SwiftUIText } from "@expo/ui/swift-ui";
import {
  accessibilityLabel,
  buttonStyle,
  controlSize,
  disabled as disabledModifier,
  frame,
  tint,
} from "@expo/ui/swift-ui/modifiers";
import { useEffect, useEffectEvent, useState } from "react";
import { Platform, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { useLive } from "@/api/LiveSessionProvider";
import { MAX_DELAY_MS } from "@/api/protocol";
import { AppText, Card } from "@/components/ui";
import { palette, spacing, useTheme } from "@/theme";
import { formatDelay } from "@/utils/formatDelay";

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
  const { status, live, send } = useLive();
  const [draft, setDraft] = useState<number | null>(null);
  // Starts at the app's lap and then stays put: the app can reach the next lap before the TV does,
  // and the button has to keep naming the lap the viewer is waiting for.
  const [tvLap, setTvLap] = useState<number | null>(null);
  if (tvLap === null && live) setTvLap(Math.max(1, live.state.lap));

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

  const lap = tvLap ?? 1;
  const totalLaps = live?.state.totalLaps ?? 0;
  const onLastLap = live !== null && lap >= totalLaps;

  const syncToLeader = () => {
    setDraft(null);
    send({ type: "syncTap", leaderLap: lap + 1 });
    setTvLap(lap + 1);
  };

  return (
    <SafeAreaView edges={BOTTOM_EDGES} style={styles.content}>
      <Card variant="elevated">
        <View>
          <AppText variant="bodyStrong">Sync to the finish line</AppText>
          <AppText variant="callout" color="textSecondary">
            Set the lap your TV shows, then tap the moment the leader starts the next one.
          </AppText>
        </View>
        <View style={styles.row}>
          <AppText variant="body" style={styles.fill}>
            Lap on your TV
          </AppText>
          <StepButton
            label="−"
            description="Previous lap"
            disabled={disabled || lap <= 1}
            onPress={() => setTvLap(lap - 1)}
          />
          <AppText variant="headline" tabular style={styles.lap}>
            {tvLap ?? "–"}
          </AppText>
          <StepButton
            label="+"
            description="Next lap"
            disabled={disabled || onLastLap}
            onPress={() => setTvLap(lap + 1)}
          />
        </View>
        <WideButton
          label={onLastLap ? "No laps left to sync to" : `Leader starts lap ${lap + 1}`}
          disabled={disabled || onLastLap}
          onPress={syncToLeader}
        />
      </Card>
      <Card variant="elevated">
        <View style={styles.row}>
          <AppText variant="bodyStrong" style={styles.fill}>
            Your delay
          </AppText>
          <StepButton
            label="−1 s"
            description="One second less"
            disabled={disabled || delay <= 0}
            onPress={() => nudge(-1)}
          />
          <AppText variant="headline" tabular style={styles.delay}>
            {delay > 0 ? `+${formatDelay(delay)}` : "Live"}
          </AppText>
          <StepButton
            label="+1 s"
            description="One second more"
            disabled={disabled || delay >= MAX_DELAY_S}
            onPress={() => nudge(1)}
          />
        </View>
      </Card>
      <WideButton label="Back to live" secondary disabled={disabled || delay === 0} onPress={() => setDraft(0)} />
    </SafeAreaView>
  );
}

type StepButtonProps = {
  label: string;
  /** What a screen reader says instead of the label. */
  description: string;
  onPress: () => void;
  disabled: boolean;
};

function StepButton({ label, description, onPress, disabled }: StepButtonProps) {
  const { scheme, colors } = useTheme();
  return (
    <Host matchContents colorScheme={scheme} seedColor={colors.link}>
      <Button
        label={label}
        variant="outlined"
        disabled={disabled}
        onPress={onPress}
        modifiers={
          Platform.OS === "ios" ? [accessibilityLabel(description)] : [semantics({ contentDescription: description })]
        }
      />
    </Host>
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
  // Wide enough for any value, so the buttons stay put under the thumb.
  lap: {
    minWidth: 32,
    textAlign: "center",
  },
  delay: {
    minWidth: 72,
    textAlign: "center",
  },
});
