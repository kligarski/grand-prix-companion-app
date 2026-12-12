import { useEffect, useEffectEvent, useRef } from "react";
import { AppState } from "react-native";

import type { RaceSummary } from "@/api/raceSummary";
import { darkColors, palette } from "@/theme";

import RaceActivity, { type RaceActivityTheme } from "../../modules/race-activity";

/** Always dark, like the Dynamic Island. */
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
 * Shows the race in a Live Activity while the calling screen is mounted (iOS only). It updates only while
 * the app is open, and for a few seconds after the user leaves it: iOS ignores updates from an app kept
 * alive only by background audio. It catches up when they return. iOS only starts one in the foreground,
 * so one the user dismissed comes back with the next change after they return. At the chequered flag it
 * ends with the result, which stays on the Lock Screen.
 */
export function useRaceActivity(summary: RaceSummary | null) {
  const activityId = useRef<string | null>(null);

  const sync = useEffectEvent(() => {
    if (!RaceActivity || !summary) return;
    const id = activityId.current;
    if (!id) {
      // iOS only starts one in the foreground, and there's none for a finished race.
      if (summary.flag === "chequered" || AppState.currentState !== "active") return;
      try {
        activityId.current = RaceActivity.start(THEME, summary);
      } catch {
        // Refused (e.g. Live Activities are off for the app in Settings): the screen works without one.
      }
      return;
    }
    if (summary.flag === "chequered") {
      activityId.current = null;
      RaceActivity.end(id, summary); // stays on the Lock Screen with the result
    } else if (!RaceActivity.update(id, summary)) {
      activityId.current = null; // the user removed it: the next change starts a new one
    }
  });

  const end = useEffectEvent(() => {
    if (activityId.current) RaceActivity?.end(activityId.current, null);
    activityId.current = null;
  });

  // A new summary object comes with every socket update (every 250 ms); only a change in what it
  // shows reaches the activity.
  const summaryJson = JSON.stringify(summary);
  useEffect(() => sync(), [summaryJson]);
  // End the activity when the screen unmounts.
  useEffect(() => {
    return () => end();
  }, []);
}
