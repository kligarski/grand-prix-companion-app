import { Image } from "expo-image";
import { ActivityIndicator, FlatList, Platform, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { useSessionData } from "@/api/LiveSessionProvider";
import type { Round } from "@/api/protocol";
import { circuitId, trackLengthKm } from "@/ar/circuits";
import { PICTURE_ASPECT, TrackPicturesProvider, useTrackPicture } from "@/ar/TrackPictures";
import { useTrackShape } from "@/ar/useTrackShape";
import { SeasonPendingMessage } from "@/components/ScreenMessage";
import { AppText, Card } from "@/components/ui";
import { useScreenHeader } from "@/hooks/useScreenHeader";
import { TextLinkButton } from "@/components/TextLinkButton";
import { createThemedStyles, palette, radii, spacing, useTheme } from "@/theme";

// Android draws edge to edge, so the end of the list needs the navigation bar's height.
const BOTTOM_EDGES = Platform.OS === "android" ? (["bottom"] as const) : ([] as const);

/** One circuit: a picture of its model as drawn in AR, its name, where it is and how long a lap is. */
function TrackCard({ round }: { round: Round }) {
  const styles = useStyles();
  const { colors } = useTheme();
  const id = circuitId(round);
  const { circuit, shape, failed, loading, retry } = useTrackShape(id);
  const picture = useTrackPicture(id, circuit, shape);

  return (
    <Card>
      <View style={styles.model}>
        {picture ? (
          <Image source={{ uri: picture }} style={StyleSheet.absoluteFill} contentFit="cover" />
        ) : picture === null ? (
          <AppText variant="callout" color="textSecondary">
            Couldn&apos;t draw the track
          </AppText>
        ) : failed && !loading ? (
          <>
            <AppText variant="callout" color="textSecondary">
              Couldn&apos;t load the track
            </AppText>
            <TextLinkButton label="Retry" onPress={retry} />
          </>
        ) : (
          <ActivityIndicator color={colors.textSecondary} />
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
    <TrackPicturesProvider>
      <FlatList
        data={season.schedule}
        keyExtractor={(round) => String(round.round)}
        renderItem={({ item }) => <TrackCard round={item} />}
        contentInsetAdjustmentBehavior="automatic"
        // Opaque, to cover the view the pictures are taken in.
        style={styles.list}
        contentContainerStyle={layout.content}
        ListFooterComponent={<SafeAreaView edges={BOTTOM_EDGES} />}
      />
    </TrackPicturesProvider>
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
  // Black like the model's base, so the base's edge doesn't show against it.
  model: {
    aspectRatio: PICTURE_ASPECT,
    borderRadius: radii.md,
    overflow: "hidden",
    backgroundColor: palette.black,
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
  },
}));
