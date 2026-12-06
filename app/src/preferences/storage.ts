import Storage from "expo-sqlite/kv-store";

import type { RaceAlertKind } from "@/api/raceAlerts";
import type { ThemePreference } from "@/theme";

export type Preferences = {
  version: 1;
  /** Three-letter code of the favourite driver, e.g. "VER". null when none was picked. */
  favouriteDriverCode: string | null;
  /** Whether onboarding was finished, with or without a favourite. */
  onboardingDone: boolean;
  /** Whether results and standings are shown without a blur. */
  showSpoilers: boolean;
  appearance: ThemePreference;
  /** Whether the live screen shows the race in a Live Activity (iOS) or a live update (Android). */
  liveActivity: boolean;
  /** Which race alerts the live screen sends while the app is in the background. */
  alerts: Record<RaceAlertKind, boolean>;
};

export const DEFAULT_PREFERENCES: Preferences = {
  version: 1,
  favouriteDriverCode: null,
  onboardingDone: false,
  showSpoilers: true,
  appearance: "system",
  liveActivity: true,
  alerts: { flags: true, favourite: true, result: true },
};

const KEY = "preferences";
const APPEARANCES: readonly ThemePreference[] = ["system", "light", "dark"];

function booleanOr(value: unknown, fallback: boolean): boolean {
  return typeof value === "boolean" ? value : fallback;
}

function parseAlerts(value: unknown): Preferences["alerts"] {
  const stored = (typeof value === "object" && value !== null ? value : {}) as Partial<Record<RaceAlertKind, unknown>>;
  const defaults = DEFAULT_PREFERENCES.alerts;
  return {
    flags: booleanOr(stored.flags, defaults.flags),
    favourite: booleanOr(stored.favourite, defaults.favourite),
    result: booleanOr(stored.result, defaults.result),
  };
}

/** Keeps each stored field that has the right type and falls back to the default for the rest. */
function parse(value: unknown): Preferences {
  if (typeof value !== "object" || value === null) return DEFAULT_PREFERENCES;
  const stored = value as Partial<Record<keyof Preferences, unknown>>;
  const defaults = DEFAULT_PREFERENCES;
  return {
    version: 1,
    favouriteDriverCode:
      typeof stored.favouriteDriverCode === "string" ? stored.favouriteDriverCode : defaults.favouriteDriverCode,
    onboardingDone: booleanOr(stored.onboardingDone, defaults.onboardingDone),
    showSpoilers: booleanOr(stored.showSpoilers, defaults.showSpoilers),
    appearance: APPEARANCES.find((appearance) => appearance === stored.appearance) ?? defaults.appearance,
    liveActivity: booleanOr(stored.liveActivity, defaults.liveActivity),
    alerts: parseAlerts(stored.alerts),
  };
}

/** Reads the stored preferences synchronously, so the first render already has them. */
export function readPreferences(): Preferences {
  try {
    const json = Storage.getItemSync(KEY);
    return json ? parse(JSON.parse(json)) : DEFAULT_PREFERENCES;
  } catch (error) {
    console.warn("Couldn't read preferences, using the defaults", error);
    return DEFAULT_PREFERENCES;
  }
}

export function writePreferences(preferences: Preferences) {
  try {
    Storage.setItemSync(KEY, JSON.stringify(preferences));
  } catch (error) {
    console.warn("Couldn't save preferences", error);
  }
}

export function clearPreferences() {
  try {
    Storage.removeItemSync(KEY);
  } catch (error) {
    console.warn("Couldn't clear preferences", error);
  }
}
