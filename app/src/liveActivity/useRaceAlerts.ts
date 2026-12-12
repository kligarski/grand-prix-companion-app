import {
  AndroidImportance,
  dismissNotificationAsync,
  requestPermissionsAsync,
  scheduleNotificationAsync,
  setNotificationChannelAsync,
} from "expo-notifications";
import { useEffect, useEffectEvent, useRef } from "react";
import { AppState } from "react-native";

import type { SessionDetails } from "@/api/protocol";
import { raceAlerts, type RaceAlertKind } from "@/api/raceAlerts";
import type { LiveSession } from "@/api/useLiveSession";

const CHANNEL_ID = "race_alerts";

/** One notification for all alerts: a new one replaces the last, so at most one sits next to the activity. */
const IDENTIFIER = "race-alert";

// Not dismissAllNotificationsAsync: on Android that also removes the live update.
const clear = () => {
  dismissNotificationAsync(IDENTIFIER);
};

/**
 * While the calling screen is mounted and the app is in the background, sends a notification for each
 * enabled alert (in the foreground the user is watching the race). New snapshots (connect, reconnect,
 * replay jump) are ignored. Leaving the screen removes the last alert. The app has to keep running to
 * see changes: useKeepAlive on iOS, the live update's foreground service on Android.
 */
export function useRaceAlerts(
  session: SessionDetails | null,
  live: LiveSession | null,
  favouriteCode: string | null,
  enabled: Record<RaceAlertKind, boolean>,
) {
  const previous = useRef<LiveSession | null>(null);

  useEffect(() => {
    // Android 13+ only asks once a channel exists. This is also the permission the live update needs.
    setNotificationChannelAsync(CHANNEL_ID, {
      name: "Race alerts",
      importance: AndroidImportance.HIGH,
    })
      .then(() => requestPermissionsAsync())
      .catch(() => {}); // the screen works without them: no alerts or live update
    clear(); // left over from an earlier run
    return clear;
  }, []);

  const alertOnChange = useEffectEvent((next: LiveSession | null) => {
    const before = previous.current;
    previous.current = next;
    if (!before || !next || !session || AppState.currentState === "active") return;
    for (const alert of raceAlerts(before, next, session, favouriteCode)) {
      if (!enabled[alert.kind]) continue;
      scheduleNotificationAsync({
        identifier: IDENTIFIER,
        content: { title: alert.title, body: alert.body },
        trigger: { channelId: CHANNEL_ID },
      }).catch(() => {}); // not allowed: the alert is dropped
    }
  });

  useEffect(() => alertOnChange(live), [live]);
}
