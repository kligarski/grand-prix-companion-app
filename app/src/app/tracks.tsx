import { ActivityIndicator, FlatList, Platform, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { useSessionData } from "@/api/LiveSessionProvider";
import type { Round } from "@/api/protocol";
import { circuitId, trackLengthKm } from "@/ar/circuits";
import { TrackView } from "@/ar/TrackView";
import { useTrackShape } from "@/ar/useTrackShape";
import { SeasonPendingMessage } from "@/components/ScreenMessage";
import { AppText, Card } from "@/components/ui";
import { useScreenHeader } from "@/hooks/useScreenHeader";
import { TextLinkButton } from "@/components/TextLinkButton";
import { createThemedStyles, darkColors, palette, radii, spacing } from "@/theme";

// Android draws edge to edge, so the end of the list needs the navigation bar's height.
const BOTTOM_EDGES = Platform.OS === "android" ? (["bottom"] as const) : ([] as const);

/** The model's frame in a card. */
const MODEL_ASPECT = 4 / 3;
/**
 * How many screens of cards stay drawn beyond the visible one. Each model is a GL view of its own,
 * and Android allows only so many at once, so the list keeps few of them.
 */
const WINDOW_SIZE = 3;

/** One circuit: its model as drawn in AR, its name, where it is and how long a lap is. */
function TrackCard({ round }: { round: Round }) {
  const styles = useStyles();
  const id = circuitId(round);
  const { circuit, shape, failed, loading, retry } = useTrackShape(id);
  const showError = !shape && failed && !loading;

  return (
    <Card>
      {/* Dark behind the model and the spinner; the error keeps the card's colours, for the link's sake. */}
      <View style={[styles.model, !showError && styles.modelDark]}>
        {shape ? (
          <TrackView shape={shape} background={palette.trackBackdrop} style={StyleSheet.absoluteFill} />
        ) : showError ? (
          <>
            <AppText variant="callout" color="textSecondary">
              Couldn&apos;t load the track
            </AppText>
            <TextLinkButton label="Retry" onPress={retry} />
          </>
        ) : (
          <ActivityIndicator color={darkColors.textSecondary} />
        )}
      </View>
      <View>
        <AppText variant="headline">{round.circuit}</AppText>
        <AppText variant="callout" color="textSecondary">
          {[
            `${round.locality}, ${round.country}`,
            circuit ? `approx. ${trackLengthKm(circuit.outline).toFixed(2)} km` : null,
          ]
            .filter(Boolean)
            .join(" · ")}
        </AppText>
      </View>
    </Card>
  );
}

/** Every circuit on the calendar as a 3D model, in calendar order. */
export default function Tracks() {
  const { season } = useSessionData();
  const styles = useStyles();

  useScreenHeader({ title: "Tracks" });

  if (!season) return <SeasonPendingMessage errorMessage="Couldn't load the tracks" />;

  return (
    <FlatList
      data={season.schedule}
      keyExtractor={(round) => String(round.round)}
      windowSize={WINDOW_SIZE}
      initialNumToRender={2}
      renderItem={({ item }) => <TrackCard round={item} />}
      contentInsetAdjustmentBehavior="automatic"
      style={styles.list}
      contentContainerStyle={layout.content}
      ListFooterComponent={<SafeAreaView edges={BOTTOM_EDGES} />}
    />
  );
}

const layout = StyleSheet.create({
  content: {
    padding: spacing.lg,
    gap: spacing.lg,
  },
});

const useStyles = createThemedStyles(({ colors }) => ({
  list: {
    backgroundColor: colors.background,
  },
  model: {
    aspectRatio: MODEL_ASPECT,
    borderRadius: radii.md,
    overflow: "hidden",
    backgroundColor: colors.surfaceElevated,
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
  },
  modelDark: {
    backgroundColor: palette.trackBackdrop,
  },
}));
