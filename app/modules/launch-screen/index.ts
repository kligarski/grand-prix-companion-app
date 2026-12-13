import { requireOptionalNativeModule } from "expo";

import type { ThemePreference } from "@/theme";

type LaunchScreenModule = {
  setAppearance(appearance: ThemePreference): Promise<void>;
};

export default requireOptionalNativeModule<LaunchScreenModule>("LaunchScreen");
