import { router } from "expo-router";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";

import { useLive, useSessionData } from "@/api/LiveSessionProvider";
import { toRaceControlEntries } from "@/api/raceControl";
import { toRaceSummary } from "@/api/raceSummary";
import { toTimingEntries } from "@/api/timing";
import { toTrackSectors } from "@/api/trackSectors";
import { useTrackShape } from "@/ar/useTrackShape";
import { ArButton } from "@/components/ArButton";
import { BroadcastSyncSheet } from "@/components/BroadcastSyncSheet";
import { LapCard } from "@/components/LapCard";
import { LiveTimingSheet } from "@/components/LiveTimingSheet";
import { LiveTrackMap } from "@/components/LiveTrackMap";
import { RaceControlCard } from "@/components/RaceControlCard";
import { RaceControlSheet } from "@/components/RaceControlSheet";
import { useAppeared } from "@/hooks/useAppeared";
import { useLiveHeader } from "@/hooks/useLiveHeader";
import { useKeepAlive } from "@/liveActivity/useKeepAlive";
import { useRaceActivity } from "@/liveActivity/useRaceActivity";
import { useRaceAlerts } from "@/liveActivity/useRaceAlerts";
import { usePreferences } from "@/preferences/PreferencesProvider";
import { spacing } from "@/theme";
import { formatDelay } from "@/utils/formatDelay";

// On iOS the screen's content runs under the native header, so the expanded sheet would slide under
// the navigation bar. The app's root safe area only covers the status bar; a provider inside the
// screen measures the screen's own safe area, which includes the navigation bar. A margin rather
// than padding, because the sheet fills its container absolutely and padding doesn't move it. On
// Android the content already starts below the app bar, so the top edge adds nothing there.
const TOP_EDGES = ["top"] as const;

const openAssistant = () => router.push("/assistant");

export default function Live() {
  const { session } = useSessionData();
  const { live } = useLive();
  const { circuit } = useTrackShape(session?.circuitId);
  const { favouriteDriverCode, liveActivity, alerts } = usePreferences();
  const [mapOpen, setMapOpen] = useState(false);
  const [mapCovered, setMapCovered] = useState(false);
  const [raceControlOpen, setRaceControlOpen] = useState(false);
  const [syncOpen, setSyncOpen] = useState(false);
  const appeared = useAppeared();
  const messages = live?.state.raceControl;
  const track = circuit && toTrackSectors(circuit);
  const delay = live ? Math.round(live.delayMs / 1000) : 0;
  const raceControl = messages && session ? toRaceControlEntries(messages, session.raceStartT, track) : null;
  const summary = session && live ? toRaceSummary(session, live, favouriteDriverCode) : null;
  const anyAlertOn = Object.values(alerts).some(Boolean);
  // useKeepAlive keeps the iOS app running for background alerts; on Android the live update's foreground
  // service does. useRaceAlerts also asks for the notification permission the live update needs.
  // It runs for the Live Activity too: the socket stays connected, so the card is current the moment the
  // user returns.
  useKeepAlive(liveActivity || anyAlertOn);
  useRaceActivity(summary, liveActivity);
  useRaceAlerts(session, live, favouriteDriverCode, alerts);

  useLiveHeader({
    title: session?.meeting.replace("Grand Prix", "GP") ?? "",
    subtitle: live && session ? `${session.name} · ${delay > 0 ? `${formatDelay(delay)} behind` : "Live"}` : undefined,
    delay,
    onSync: () => setSyncOpen(true),
    onAsk: openAssistant,
  });

  return (
    <SafeAreaProvider>
      <SafeAreaView edges={TOP_EDGES} mode="margin" style={styles.screen}>
        {/* The map and the timing rows are slow to render the first time, so they come once the screen
            is in: see `useAppeared`. Until then the sheet shows grey rows and the map gets ready unseen. */}
        <View style={styles.map}>
          <LiveTrackMap ready={appeared} covered={mapCovered} open={mapOpen} onOpenChange={setMapOpen} />
        </View>
        <View style={styles.widgets}>
          {live && raceControl ? (
            <View style={styles.row}>
              <RaceControlCard
                latest={raceControl[0]}
                status={live.state.trackStatus}
                onPress={() => setRaceControlOpen(true)}
              />
              <LapCard lap={live.state.lap} totalLaps={live.state.totalLaps} />
            </View>
          ) : null}
          {circuit && appeared ? (
            <View style={styles.arButton}>
              <ArButton />
            </View>
          ) : null}
        </View>
        <LiveTimingSheet
          entries={toTimingEntries(session, live)}
          favouriteCode={favouriteDriverCode ?? undefined}
          hidden={mapOpen}
          placeholder={!appeared}
          onCoverChange={setMapCovered}
        />
        <RaceControlSheet
          open={raceControlOpen}
          onClose={() => setRaceControlOpen(false)}
          entries={raceControl}
          lap={live?.state.lap ?? 0}
          totalLaps={live?.state.totalLaps ?? 0}
        />
        <BroadcastSyncSheet open={syncOpen} onClose={() => setSyncOpen(false)} />
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  map: {
    ...StyleSheet.absoluteFill,
  },
  widgets: {
    padding: spacing.lg,
    gap: spacing.md,
    pointerEvents: "box-none",
  },
  row: {
    flexDirection: "row",
    gap: spacing.sm,
  },
  arButton: {
    alignSelf: "flex-end",
  },
});
