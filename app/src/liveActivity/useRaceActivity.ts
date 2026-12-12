import { useEffect, useEffectEvent, useRef } from "react";
import { AppState, PermissionsAndroid, Platform } from "react-native";

import type { RaceSummary } from "@/api/raceSummary";
import { darkColors, palette } from "@/theme";

import RaceActivity, { type RaceActivityTheme } from "../../modules/race-activity";

/** Always dark, like the Dynamic Island. Android only uses `flags`, for the lap bar. */
const THEME: RaceActivityTheme = {
  background: darkColors.surface,
  text: darkColors.text,
  textSecondary: darkColors.textSecondary,
  progress: darkColors.link,
  flags: {
    green: palette.flagGreen,
    yellow: palette.flagYellow,
    sc: palette.flagYellow,
    vsc: palette.flagYellow,
    vscEnding: palette.flagYellow,
    red: palette.flagRed,
    chequered: darkColors.text,
  },
  tyres: {
    SOFT: palette.tyreSoft,
    MEDIUM: palette.tyreMedium,
    HARD: palette.tyreHard,
    INTERMEDIATE: palette.tyreIntermediate,
    WET: palette.tyreWet,
  },
};

/**
 * Shows the race while the calling screen is mounted: in a Live Activity on iOS, and in a live update (an
 * ongoing notification with a status bar chip) on Android. Both only start while the app is in the
 * foreground, so one the user dismissed (iOS), or stopped or swiped away (Android), comes back with the
 * next change after they return to the app. At the chequered flag it ends with the result, which stays on
 * the Lock Screen (iOS) or in the notification shade (Android).
 *
 * - Android: the live update's foreground service keeps the app running, so it stays current in the
 *   background, until the user stops it or if notifications aren't allowed.
 * - iOS: it updates only while the app is open and briefly after: iOS ignores updates from an app kept
 *   alive only by background audio, and push updates would need APNs (a paid Apple account). It catches
 *   up when the user returns.
 */
export function useRaceActivity(summary: RaceSummary | null) {
  const activityId = useRef<string | null>(null);
  // Android: the user stopped the updates, so none until they return to the app.
  const stoppedByUser = useRef(false);

  const sync = useEffectEvent(() => {
    if (!RaceActivity || !summary || stoppedByUser.current) return;
    const id = activityId.current;
    if (!id) {
      // It only starts in the foreground, and there's none for a finished race.
      if (summary.flag === "chequered" || AppState.currentState !== "active") return;
      try {
        activityId.current = RaceActivity.start(THEME, summary);
      } catch {
        // Refused (Live Activities off for the app on iOS, notifications not allowed on Android): the screen
        // works without one.
      }
      return;
    }
    if (summary.flag === "chequered") {
      activityId.current = null;
      RaceActivity.end(id, summary); // stays on the Lock Screen or in the shade with the result
    } else if (!RaceActivity.update(id, summary)) {
      // The user dismissed it. On Android they can do that from the shade with the app still in the
      // foreground, so wait until they come back to the app, or the next change would restart it at once.
      activityId.current = null;
      if (Platform.OS === "android") stoppedByUser.current = true;
    }
  });

  const end = useEffectEvent(() => {
    if (activityId.current) RaceActivity?.end(activityId.current, null);
    activityId.current = null;
  });

  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") stoppedByUser.current = false;
    });
    return () => subscription.remove();
  }, []);

  // Android 13+ asks to allow notifications here; the live update starts with the next change after they are.
  useEffect(() => {
    if (Platform.OS === "android") PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS);
  }, []);

  // A new summary object comes with every socket update (every 250 ms); only a change in what it
  // shows reaches the activity.
  const summaryJson = JSON.stringify(summary);
  useEffect(() => sync(), [summaryJson]);
  // End the activity when the screen unmounts.
  useEffect(() => {
    return () => end();
  }, []);
}
