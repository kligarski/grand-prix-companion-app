import type { ReactNode } from "react";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";

import { useSessionData } from "@/api/LiveSessionProvider";
import { ScreenMessage } from "@/components/ScreenMessage";

import type { TrackShape } from "./trackShape";
import { useTrackShape } from "./useTrackShape";

type Props = {
  children: (shape: TrackShape) => ReactNode;
  /** Where the spinner or the error sits; the whole parent by default. */
  messageStyle?: StyleProp<ViewStyle>;
};

/**
 * Renders `children` with the model of the live session's track, once the session and the track have
 * loaded. Until then it shows a spinner, or an error with Retry.
 */
export function WithTrackShape({ children, messageStyle = styles.fill }: Props) {
  const { session, sessionError, loading: sessionLoading, reload } = useSessionData();
  const { shape, failed, loading, retry } = useTrackShape(session?.circuitId);

  if (session && shape) return children(shape);

  let message: ReactNode;
  if (!session) {
    message =
      sessionError && !sessionLoading ? (
        <ScreenMessage message="Couldn't load the session" onRetry={reload} />
      ) : (
        <ScreenMessage message="Loading…" loading />
      );
  } else {
    message =
      failed && !loading ? (
        <ScreenMessage message="Couldn't load the track" onRetry={retry} />
      ) : (
        <ScreenMessage message="Loading…" loading />
      );
  }
  return <View style={messageStyle}>{message}</View>;
}

const styles = StyleSheet.create({
  fill: {
    flex: 1,
  },
});
