import { useEffect, useState, type ReactNode } from "react";
import { ScrollView, StyleSheet } from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";

import { ASSISTANT_MODEL, downloadState, type AssistantModel } from "@/assistant/models";
import { AssistantChat } from "@/components/AssistantChat";
import { DownloadCard } from "@/components/AssistantSetup";
import { ScreenMessage } from "@/components/ScreenMessage";
import { useScreenHeader } from "@/hooks/useScreenHeader";
import { spacing } from "@/theme";

// As on the live screen: on iOS the content runs under the native header, and the ScrollViews here
// aren't the screen's first view, so they don't move out from under it themselves. A provider
// inside the screen measures its own safe area, which includes the navigation bar. On Android the
// content already starts below the app bar, so the top edge adds nothing there.
const TOP_EDGES = ["top"] as const;

function Screen({ children }: { children: ReactNode }) {
  return (
    <SafeAreaProvider>
      <SafeAreaView edges={TOP_EDGES} mode="margin" style={styles.screen}>
        {children}
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

type DownloadState = Awaited<ReturnType<typeof downloadState>>;

/** Whether the model's files are on the phone, all or in part; null while checking. */
function useDownloadState(model: AssistantModel): DownloadState | null {
  const [result, setResult] = useState<{ model: AssistantModel; state: DownloadState } | null>(null);

  useEffect(() => {
    let active = true;
    downloadState(model).then(
      (state) => active && setResult({ model, state }),
      () => active && setResult({ model, state: "none" }),
    );
    return () => {
      active = false;
    };
  }, [model]);

  return result?.model === model ? result.state : null;
}

/**
 * The race assistant, opened from the live screen. Nothing downloads until the viewer agrees; a
 * model already on the phone loads straight away.
 */
export default function Assistant() {
  useScreenHeader({ title: "Race assistant", subtitle: "Knows the live timing for this session" });
  const model = ASSISTANT_MODEL;
  const download = useDownloadState(model);
  const [downloadAccepted, setDownloadAccepted] = useState(false);
  // A new attempt mounts a new session, which downloads and loads again.
  const [attempt, setAttempt] = useState(0);

  if (download === null) return <ScreenMessage message="Loading…" loading />;

  if (download !== "downloaded" && !downloadAccepted) {
    return (
      <Screen>
        <ScrollView contentContainerStyle={styles.content}>
          <DownloadCard model={model} resume={download === "partial"} onDownload={() => setDownloadAccepted(true)} />
        </ScrollView>
      </Screen>
    );
  }

  return (
    <Screen>
      <AssistantChat
        key={attempt}
        model={model}
        showProgress={download !== "downloaded"}
        onRetry={() => setAttempt((current) => current + 1)}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  content: {
    padding: spacing.lg,
  },
});
