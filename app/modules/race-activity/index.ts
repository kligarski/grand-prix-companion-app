import { requireOptionalNativeModule } from "expo";

import type { RaceFlag, RaceSummary } from "@/api/raceSummary";
import type { TyreCompound } from "@/components/ui";

/**
 * "#RRGGBB" theme colours for the activity, fixed while it runs (RaceActivityAttributes in ios/). On Android
 * only `flags` is used, to colour the lap bar.
 */
export type RaceActivityTheme = {
  background: string;
  text: string;
  textSecondary: string;
  progress: string;
  flags: Record<RaceFlag, string>;
  tyres: Record<TyreCompound, string>;
};

type RaceActivityModule = {
  /**
   * Starts the activity and returns its id. Throws when Live Activities are off for the app (iOS), when
   * notifications are off for the app (Android), or when it isn't in the foreground.
   */
  start(theme: RaceActivityTheme, summary: RaceSummary): string;
  /**
   * false once the activity is gone: removed by the user, or ended (iOS); the user stopped the updates or
   * swiped them away (Android).
   */
  update(id: string, summary: RaceSummary): boolean;
  /**
   * Pass the final summary to leave the result on the Lock Screen (iOS) or in the notification shade
   * (Android), or null to remove it at once.
   */
  end(id: string, summary: RaceSummary | null): void;
  /** Ends every race activity at once. */
  endAll(): void;
};

/**
 * The race Live Activity (ActivityKit) on iOS, and the live update (a promoted ongoing notification held by a
 * foreground service) on Android.
 */
export default requireOptionalNativeModule<RaceActivityModule>("RaceActivity");
