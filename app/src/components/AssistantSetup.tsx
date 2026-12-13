import { Button, Host } from "@expo/ui";
import { LinearProgressIndicator } from "@expo/ui/jetpack-compose";
import { fillMaxWidth } from "@expo/ui/jetpack-compose/modifiers";
import { ProgressView } from "@expo/ui/swift-ui";
import { ActivityIndicator, Platform, StyleSheet, View } from "react-native";

import { downloadSize, type AssistantModel } from "@/assistant/models";
import type { AssistantStatus } from "@/assistant/useRaceAssistant";
import { AppText, Card } from "@/components/ui";
import { spacing, useTheme } from "@/theme";

type DownloadCardProps = {
  model: AssistantModel;
  /** Whether an earlier download stopped halfway, so this one carries on from there. */
  resume: boolean;
  onDownload: () => void;
};

/** Before the download: what the assistant needs, and a button to get it or to finish getting it. */
export function DownloadCard({ model, resume, onDownload }: DownloadCardProps) {
  const { scheme } = useTheme();
  return (
    <Card>
      <AppText variant="bodyStrong">{resume ? "Finish the download" : "Download the assistant"}</AppText>
      <AppText variant="callout" color="textSecondary">
        {resume
          ? `The ${model.label} model (${downloadSize(model)}) stopped downloading before it finished. It carries on from where it stopped.`
          : `The assistant runs on your phone, so nothing you ask leaves it. It needs the ${model.label} model, ${downloadSize(model)}, downloaded once.`}
      </AppText>
      <AppText variant="footnote" color="textTertiary">
        You can delete it in Settings.
      </AppText>
      <Host matchContents colorScheme={scheme}>
        <Button label={resume ? "Continue download" : "Download"} onPress={onDownload} />
      </Host>
    </Card>
  );
}

/** A native determinate progress bar across the card, `progress` from 0 to 1. */
function ProgressBar({ progress }: { progress: number }) {
  const { scheme, colors } = useTheme();
  return (
    <Host matchContents={{ vertical: true }} colorScheme={scheme} style={styles.fullWidth}>
      {Platform.OS === "ios" ? (
        <ProgressView value={progress} />
      ) : (
        <LinearProgressIndicator progress={progress} color={colors.primary} modifiers={[fillMaxWidth()]} />
      )}
    </Host>
  );
}

type StatusProps = {
  status: Exclude<AssistantStatus, { phase: "ready" }>;
  /** Whether the files are downloading; when they were already there, this phase only checks them. */
  showProgress: boolean;
  onRetry: () => void;
};

/** Where the model is on its way to answering: downloading, loading or failed. */
export function ModelStatusCard({ status, showProgress, onRetry }: StatusProps) {
  const { colors, scheme } = useTheme();

  if (status.phase === "error") {
    return (
      <Card>
        <AppText variant="bodyStrong">{"Couldn't load the assistant"}</AppText>
        <AppText variant="callout" color="textSecondary">
          {status.message}
        </AppText>
        <Host matchContents colorScheme={scheme}>
          <Button label="Retry" variant="outlined" onPress={onRetry} />
        </Host>
      </Card>
    );
  }

  if (status.phase === "downloading" && showProgress) {
    return (
      <Card>
        <View style={styles.row}>
          <AppText variant="bodyStrong">Downloading the model…</AppText>
          <AppText variant="callout" color="textSecondary" tabular>
            {`${Math.floor(status.progress)}%`}
          </AppText>
        </View>
        <ProgressBar progress={status.progress / 100} />
        <AppText variant="footnote" color="textTertiary">
          Keep this screen open until it finishes. If you leave, it carries on from here next time.
        </AppText>
      </Card>
    );
  }

  return (
    <Card style={styles.loading}>
      <ActivityIndicator color={colors.textSecondary} />
      <AppText variant="callout" color="textSecondary">
        Loading the model…
      </AppText>
    </Card>
  );
}

const styles = StyleSheet.create({
  // The host only sizes its height to the bar, so it needs its width from the card.
  fullWidth: {
    alignSelf: "stretch",
  },
  row: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "baseline",
    gap: spacing.md,
  },
  loading: {
    flexDirection: "row",
    alignItems: "center",
  },
});
