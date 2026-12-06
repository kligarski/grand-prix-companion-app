import { requireOptionalNativeModule } from "expo";

import type { RaceFlag, RaceSummary } from "@/api/raceSummary";
import type { TyreCompound } from "@/components/ui";

/** "#RRGGBB" theme colours for the activity, fixed while it runs (RaceActivityAttributes in ios/). */
export type RaceActivityTheme = {
  background: string;
  text: string;
  textSecondary: string;
  progress: string;
  flags: Record<RaceFlag, string>;
  tyres: Record<TyreCompound, string>;
};

type RaceActivityModule = {
  /** Starts the activity and returns its id. Throws when Live Activities are off for the app or it isn't in the foreground. */
  start(theme: RaceActivityTheme, summary: RaceSummary): string;
  /** false once the activity is gone (removed by the user, or ended). */
  update(id: string, summary: RaceSummary): boolean;
  /** Pass the final summary to leave the result on the Lock Screen, or null to remove it at once. */
  end(id: string, summary: RaceSummary | null): void;
  /** Ends every race activity at once. */
  endAll(): void;
};

/** ActivityKit for the race Live Activity: iOS only, null on Android. */
export default requireOptionalNativeModule<RaceActivityModule>("RaceActivity");
