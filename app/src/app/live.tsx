import { router } from "expo-router";
import { StyleSheet, View } from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";

import { useLive, useSessionData } from "@/api/LiveSessionProvider";
import { toRaceSummary } from "@/api/raceSummary";
import { toTimingEntries } from "@/api/timing";
import { LiveTimingSheet } from "@/components/LiveTimingSheet";
import { TextLinkButton } from "@/components/TextLinkButton";
import { useScreenHeader } from "@/hooks/useScreenHeader";
import { useKeepAlive } from "@/liveActivity/useKeepAlive";
import { useRaceActivity } from "@/liveActivity/useRaceActivity";
import { useRaceAlerts } from "@/liveActivity/useRaceAlerts";
import { usePreferences } from "@/preferences/PreferencesProvider";
import { spacing } from "@/theme";

// On iOS the screen's content runs under the native header, so the expanded sheet would slide under
// the navigation bar. The app's root safe area only covers the status bar; a provider inside the
// screen measures the screen's own safe area, which includes the navigation bar. A margin rather
// than padding, because the sheet fills its container absolutely and padding doesn't move it. On
// Android the content already starts below the app bar, so the top edge adds nothing there.
const TOP_EDGES = ["top"] as const;

export default function Live() {
  const { session } = useSessionData();
  const { live } = useLive();
  const { favouriteDriverCode, liveActivity, alerts } = usePreferences();
  const summary = session && live ? toRaceSummary(session, live, favouriteDriverCode) : null;
  const anyAlertOn = Object.values(alerts).some(Boolean);
  // useKeepAlive keeps the iOS app running for background alerts; on Android the live update's foreground
  // service does. useRaceAlerts also asks for the notification permission the live update needs.
  // It runs for the Live Activity too: the socket stays connected, so the card is current the moment the
  // user returns.
  useKeepAlive(liveActivity || anyAlertOn);
  useRaceActivity(summary, liveActivity);
  useRaceAlerts(session, live, favouriteDriverCode, alerts);

  useScreenHeader({
    title: session?.meeting ?? "",
    subtitle: live && session ? `${session.name} · Lap ${live.state.lap}/${live.state.totalLaps}` : undefined,
  });

  return (
    <SafeAreaProvider>
      <SafeAreaView edges={TOP_EDGES} mode="margin" style={styles.screen}>
        {/* Widgets and the track map go here, above the collapsed sheet. */}
        <View style={styles.reserved}>
          <TextLinkButton label="Track in AR" onPress={() => router.push("/ar")} />
        </View>
        <LiveTimingSheet entries={toTimingEntries(session, live)} favouriteCode={favouriteDriverCode ?? undefined} />
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  reserved: {
    flex: 1,
    alignItems: "center",
    paddingTop: spacing.lg,
  },
});
