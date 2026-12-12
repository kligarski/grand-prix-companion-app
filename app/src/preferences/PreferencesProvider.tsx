import { createContext, use, useRef, useState, type ReactNode } from "react";

import type { RaceAlertKind } from "@/api/raceAlerts";
import type { ThemePreference } from "@/theme";

import { clearPreferences, DEFAULT_PREFERENCES, readPreferences, writePreferences, type Preferences } from "./storage";

export type PreferencesContextValue = Preferences & {
  setFavouriteDriver: (code: string | null) => void;
  setShowSpoilers: (showSpoilers: boolean) => void;
  setAppearance: (appearance: ThemePreference) => void;
  setLiveActivity: (liveActivity: boolean) => void;
  setAlert: (kind: RaceAlertKind, on: boolean) => void;
  /** Saves the favourite (null when skipped) and marks onboarding as done. */
  completeOnboarding: (code: string | null) => void;
  /** Clears the stored preferences, which brings back onboarding. */
  reset: () => void;
};

const PreferencesContext = createContext<PreferencesContextValue | null>(null);

/** Persisted user preferences. Read synchronously on mount, so the first screen is already the right one. */
export function PreferencesProvider({ children }: { children: ReactNode }) {
  const [preferences, setPreferences] = useState(readPreferences);
  // The latest value, including changes not rendered yet, so two setters in one event both stick.
  const latest = useRef(preferences);

  const update = (changes: Partial<Preferences>) => {
    const next = { ...latest.current, ...changes };
    latest.current = next;
    writePreferences(next);
    setPreferences(next);
  };

  const reset = () => {
    clearPreferences();
    latest.current = DEFAULT_PREFERENCES;
    setPreferences(DEFAULT_PREFERENCES);
  };

  return (
    <PreferencesContext
      value={{
        ...preferences,
        setFavouriteDriver: (favouriteDriverCode) => update({ favouriteDriverCode }),
        setShowSpoilers: (showSpoilers) => update({ showSpoilers }),
        setAppearance: (appearance) => update({ appearance }),
        setLiveActivity: (liveActivity) => update({ liveActivity }),
        setAlert: (kind, on) => update({ alerts: { ...latest.current.alerts, [kind]: on } }),
        completeOnboarding: (favouriteDriverCode) => update({ favouriteDriverCode, onboardingDone: true }),
        reset,
      }}
    >
      {children}
    </PreferencesContext>
  );
}

export function usePreferences(): PreferencesContextValue {
  const preferences = use(PreferencesContext);
  if (!preferences) {
    throw new Error("usePreferences must be used inside <PreferencesProvider>");
  }
  return preferences;
}
