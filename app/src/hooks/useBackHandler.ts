import { useEffect, useEffectEvent } from "react";
import { BackHandler } from "react-native";

export function useBackHandler(active: boolean, onBack: () => void) {
  const handleBack = useEffectEvent(() => {
    onBack();
    return true;
  });

  useEffect(() => {
    if (!active) return;
    const subscription = BackHandler.addEventListener("hardwareBackPress", () => handleBack());
    return () => subscription.remove();
  }, [active]);
}
