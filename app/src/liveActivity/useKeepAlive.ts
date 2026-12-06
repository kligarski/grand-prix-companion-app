import { createAudioPlayer, setAudioModeAsync } from "expo-audio";
import { useEffect } from "react";
import { Platform } from "react-native";

/**
 * Keeps the app running in the background while the calling screen is mounted and `enabled` (iOS), so the
 * live socket stays connected and race alerts still go out. It does not keep the Live Activity current:
 * iOS ignores activity updates from an app that is only playing background audio.
 *
 * iOS suspends a backgrounded app unless it plays audio, so this loops a second of silence, mixed with
 * other apps' audio (the user's music keeps playing) and not shown in Now Playing.
 * App Review would reject this; it's fine for an app that never ships.
 * After an interruption iOS doesn't resume from (or unplugged headphones) it stays stopped until the
 * screen is opened again.
 */
export function useKeepAlive(enabled: boolean) {
  useEffect(() => {
    if (Platform.OS !== "ios" || !enabled) return;
    const player = createAudioPlayer(require("../../assets/audio/silence.wav"));
    player.loop = true;
    let cancelled = false;
    // Set the mode before playing, or the user's music is interrupted. playsInSilentMode is needed too:
    // without it iOS won't play in the background.
    setAudioModeAsync({ playsInSilentMode: true, shouldPlayInBackground: true, interruptionMode: "mixWithOthers" })
      .then(() => {
        if (!cancelled) player.play();
      })
      // Without background audio the app is just suspended when backgrounded.
      .catch(() => {});
    return () => {
      cancelled = true;
      // pause() first: it deactivates the audio session, which release() alone doesn't.
      player.pause();
      player.release();
    };
  }, [enabled]);
}
