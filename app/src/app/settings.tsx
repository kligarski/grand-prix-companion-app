import { FieldGroup, Host, ListItem, Switch } from "@expo/ui";
import {
  SegmentedButton,
  SingleChoiceSegmentedButtonRow,
  Switch as ComposeSwitch,
  Text as ComposeText,
} from "@expo/ui/jetpack-compose";
import { fillMaxWidth, toggleable, weight } from "@expo/ui/jetpack-compose/modifiers";
import { Button as SwiftUIButton, HStack, Image, Picker, Spacer, Text as SwiftUIText, VStack } from "@expo/ui/swift-ui";
import {
  accessibilityHidden,
  accessibilityHint,
  buttonStyle,
  contentShape,
  font,
  foregroundStyle,
  pickerStyle,
  scrollDisabled,
  useScrollGeometryChange,
  shapes,
  tag,
} from "@expo/ui/swift-ui/modifiers";
import { router } from "expo-router";
import { useState, type ReactNode } from "react";
import { Alert, Platform, ScrollView, StyleSheet, useWindowDimensions } from "react-native";
import { ScrollViewMarker } from "react-native-screens";

import { useSessionData } from "@/api/LiveSessionProvider";
import { ASSISTANT_MODEL, deleteDownloadedModel, downloadSize } from "@/assistant/models";
import { useScreenHeader } from "@/hooks/useScreenHeader";
import { usePreferences } from "@/preferences/PreferencesProvider";
import { createThemedStyles, palette, useTheme, type ThemePreference } from "@/theme";

const APPEARANCES: readonly { value: ThemePreference; label: string }[] = [
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
  { value: "system", label: "Automatic" },
];

const SPOILERS_FOOTER =
  "When off, results and standings stay blurred until you tap them, and the live card hides flags.";

const LIVE_ACTIVITY_LABEL = Platform.OS === "ios" ? "Live Activity" : "Live update";

const LIVE_ACTIVITY_FOOTER =
  Platform.OS === "ios"
    ? "Shows the race on the Lock Screen and in the Dynamic Island while the live screen is open. It updates while you're in the app and catches up when you come back."
    : "Shows the race in an ongoing notification and the status bar while the live screen is open. It also keeps alerts coming while the app is in the background.";

const ALERTS_FOOTER =
  "Sent while the live screen is open and the app is in the background. Favourite driver: their position at the end of each lap, pit stops and retirement.";

type FavouriteDriver = { name: string; team: string | null };

/** The favourite's full name and team from the session, or its name from the season, or its code. */
function useFavouriteDriver(): FavouriteDriver | null {
  const { favouriteDriverCode } = usePreferences();
  const { session, season } = useSessionData();
  if (!favouriteDriverCode) return null;

  const driver = session?.drivers.find((entry) => entry.code === favouriteDriverCode);
  if (driver) return { name: `${driver.firstName} ${driver.lastName}`, team: driver.team };

  const standing = season?.driverStandings.find((entry) => entry.driver.code === favouriteDriverCode);
  if (standing) return { name: `${standing.driver.firstName} ${standing.driver.lastName}`, team: null };

  return { name: favouriteDriverCode, team: null };
}

const openFavouritePicker = () => router.push("/favourite-driver");
const openTracks = () => router.push("/tracks");

/**
 * iOS: a Form row with the name over the team, and "Change" with a chevron, like a navigation link.
 * Built from SwiftUI views like the universal `ListItem` (a plain button, so the Form doesn't tint the
 * labels), which can't take these: it wraps its trailing slot in an RN host view.
 */
function FavouriteRowIos({ driver }: { driver: FavouriteDriver | null }) {
  return (
    <SwiftUIButton
      onPress={openFavouritePicker}
      modifiers={[buttonStyle("plain"), accessibilityHint("Opens the driver list")]}
    >
      <HStack spacing={12} modifiers={[contentShape(shapes.rectangle())]}>
        <VStack alignment="leading" spacing={2}>
          <SwiftUIText modifiers={[foregroundStyle({ type: "hierarchical", style: "primary" })]}>
            {driver?.name ?? "None"}
          </SwiftUIText>
          {driver?.team ? (
            <SwiftUIText
              modifiers={[
                font({ textStyle: "subheadline" }),
                foregroundStyle({ type: "hierarchical", style: "secondary" }),
              ]}
            >
              {driver.team}
            </SwiftUIText>
          ) : null}
        </VStack>
        <Spacer />
        <SwiftUIText modifiers={[foregroundStyle({ type: "hierarchical", style: "secondary" })]}>Change</SwiftUIText>
        <Image
          systemName="chevron.right"
          modifiers={[
            font({ textStyle: "footnote", weight: "semibold" }),
            foregroundStyle({ type: "hierarchical", style: "tertiary" }),
            // VoiceOver would read the symbol as "Forward"; the hint says where the row goes.
            accessibilityHidden(true),
          ]}
        />
      </HStack>
    </SwiftUIButton>
  );
}

/**
 * Android: a Material list item, "Team · tap to change", as in the design. A plain function, not a
 * component: the section styles a `ListItem` child as its row only when it gets the element itself.
 */
function favouriteListItem(driver: FavouriteDriver | null) {
  const supporting = driver?.team ? `${driver.team} · tap to change` : "Tap to change";
  return (
    <ListItem onPress={openFavouritePicker} supportingText={supporting}>
      {driver?.name ?? "None"}
    </ListItem>
  );
}

/**
 * A labelled switch row: the universal `Switch` on iOS, a Material `ListItem` on Android.
 *
 * On Android the whole rounded row toggles it and the ripple fills the row: the section clips a `ListItem`
 * child to the row shape before adding our modifiers, while a labelled universal `Switch` would sit inside
 * the row's padding with its own rectangular ripple. The trailing switch only shows the state (no
 * `onCheckedChange`), so TalkBack reads the row as one switch. A plain function for the same reason as
 * `favouriteListItem`.
 */
function switchRow(label: string, value: boolean, onValueChange: (value: boolean) => void) {
  if (Platform.OS === "ios") return <Switch label={label} value={value} onValueChange={onValueChange} />;
  return (
    <ListItem
      trailing={<ComposeSwitch value={value} />}
      modifiers={[toggleable(value, () => onValueChange(!value), { role: "switch" })]}
    >
      {label}
    </ListItem>
  );
}

type SegmentedPickerProps<T extends string> = {
  label: string;
  options: readonly { value: T; label: string }[];
  selection: T;
  onSelectionChange: (value: T) => void;
};

/**
 * One of a few options as a native segmented control: SwiftUI's segmented `Picker`, or Material
 * segmented buttons in the brand blue, as in the design.
 */
function SegmentedPicker<T extends string>({ label, options, selection, onSelectionChange }: SegmentedPickerProps<T>) {
  const { colors } = useTheme();

  if (Platform.OS === "ios") {
    return (
      <Picker<T>
        label={label}
        selection={selection}
        onSelectionChange={onSelectionChange}
        modifiers={[pickerStyle("segmented")]}
      >
        {options.map(({ value, label: optionLabel }) => (
          <SwiftUIText key={value} modifiers={[tag(value)]}>
            {optionLabel}
          </SwiftUIText>
        ))}
      </Picker>
    );
  }

  const buttonColors = {
    activeContainerColor: palette.brand,
    activeContentColor: palette.white,
    activeBorderColor: palette.brand,
    inactiveContainerColor: colors.surface,
    inactiveContentColor: colors.text,
    inactiveBorderColor: colors.border,
  };

  return (
    <SingleChoiceSegmentedButtonRow modifiers={[fillMaxWidth()]}>
      {options.map(({ value, label: optionLabel }) => (
        <SegmentedButton
          key={value}
          selected={value === selection}
          onClick={() => onSelectionChange(value)}
          colors={buttonColors}
          modifiers={[weight(1)]}
        >
          <SegmentedButton.Label>
            <ComposeText maxLines={1} softWrap={false}>
              {optionLabel}
            </ComposeText>
          </SegmentedButton.Label>
        </SegmentedButton>
      ))}
    </SingleChoiceSegmentedButtonRow>
  );
}

/** Light / Dark / Automatic. */
function AppearancePicker() {
  const { preference, setPreference } = useTheme();
  return (
    <SegmentedPicker
      label="Appearance"
      options={APPEARANCES}
      selection={preference}
      onSelectionChange={setPreference}
    />
  );
}

/** Deletes the model the assistant downloaded, after asking, and says how much space that freed. */
async function deleteModel() {
  const confirmed = await new Promise<boolean>((resolve) =>
    Alert.alert(
      "Delete the downloaded model?",
      "The assistant downloads its model again the next time you use it.",
      [
        { text: "Cancel", style: "cancel", onPress: () => resolve(false) },
        { text: "Delete", style: "destructive", onPress: () => resolve(true) },
      ],
      { cancelable: true, onDismiss: () => resolve(false) },
    ),
  );
  if (!confirmed) return;
  try {
    const freed = await deleteDownloadedModel();
    if (freed > 0) Alert.alert("Model deleted", `Freed ${formatBytes(freed)}.`);
    else Alert.alert("Nothing to delete", "No assistant model was downloaded.");
  } catch (error) {
    Alert.alert("Couldn't delete the model", error instanceof Error ? error.message : String(error));
  }
}

/** "1.3 GB", "450 MB" */
function formatBytes(bytes: number): string {
  const gb = bytes / 1e9;
  return gb >= 1 ? `${gb.toFixed(1)} GB` : `${Math.max(1, Math.round(bytes / 1e6))} MB`;
}

/**
 * iOS: a red Form button, like other destructive rows. Android: a Material list item. A plain
 * function for the same reason as `favouriteListItem`.
 */
function deleteModelRow() {
  if (Platform.OS === "ios") {
    return <SwiftUIButton role="destructive" label={DELETE_MODEL_LABEL} onPress={deleteModel} />;
  }
  return (
    <ListItem onPress={deleteModel} supportingText="Frees the space the assistant's model takes">
      {DELETE_MODEL_LABEL}
    </ListItem>
  );
}

const DELETE_MODEL_LABEL = "Delete downloaded model";

/** A section footer: plain text that the iOS Form styles itself, or secondary body text on Android. */
function Footer({ children }: { children: string }) {
  const { colors } = useTheme();
  if (Platform.OS === "ios") return <SwiftUIText>{children}</SwiftUIText>;
  return (
    <ComposeText color={colors.textSecondary} style={FOOTER_TEXT_STYLE}>
      {children}
    </ComposeText>
  );
}

/** iOS 18 reports a scroll view's content size, which sizes the form to fit its rows. */
const MEASURES_FORM = Platform.OS === "ios" && Number.parseInt(String(Platform.Version), 10) >= 18;

/**
 * Holds the settings sections: a SwiftUI `Form` on iOS, a Material grouped list on Android.
 *
 * On iOS 18+ a React Native scroll view scrolls the form, so the large title collapses: the stack follows
 * only a scroll view marked with `ScrollViewMarker`, and the form's own list is buried in the SwiftUI host.
 * The form doesn't scroll itself and its host takes the height of its rows, which SwiftUI reports
 * (until the first report, the window's height). The host ignores the safe area, which the scroll view already
 * insets. Earlier iOS versions keep the form scrolling under a title that stays large.
 */
function FormContainer({ children }: { children: ReactNode }) {
  const { scheme } = useTheme();
  const themedStyles = useStyles();
  const { height: windowHeight } = useWindowDimensions();
  const [formHeight, setFormHeight] = useState<number | null>(null);
  const measure = useScrollGeometryChange(
    MEASURES_FORM ? (geometry) => setFormHeight(geometry.contentHeight) : undefined,
  );

  if (!measure) {
    return (
      <Host style={styles.fill} colorScheme={scheme}>
        <FieldGroup style={Platform.OS === "android" ? themedStyles.fieldGroupAndroid : undefined}>
          {children}
        </FieldGroup>
      </Host>
    );
  }

  return (
    <ScrollViewMarker style={styles.fill}>
      <ScrollView contentInsetAdjustmentBehavior="automatic">
        {/* The height comes from the measured rows, so it can't be a stylesheet entry. */}
        <Host style={{ height: formHeight ?? windowHeight }} ignoreSafeArea="all" colorScheme={scheme}>
          <FieldGroup modifiers={[scrollDisabled(), measure]}>{children}</FieldGroup>
        </Host>
      </ScrollView>
    </ScrollViewMarker>
  );
}

/**
 * A native grouped list: SwiftUI `Form` on iOS, Material grouped list on Android. Every row edits a
 * stored preference, so changes apply everywhere at once and survive a relaunch.
 */
export default function Settings() {
  // iOS only: the Material large app bar collapses through nested scrolling, which the Compose list
  // inside the RN host doesn't pass on, so a tall list would scroll under a stuck expanded header.
  useScreenHeader({ title: "Settings", large: Platform.OS === "ios" });
  const { showSpoilers, setShowSpoilers, liveActivity, setLiveActivity, alerts, setAlert } = usePreferences();
  const favourite = useFavouriteDriver();

  return (
    <FormContainer>
      <FieldGroup.Section title="Favourite driver">
        {Platform.OS === "ios" ? <FavouriteRowIos driver={favourite} /> : favouriteListItem(favourite)}
      </FieldGroup.Section>
      <FieldGroup.Section title="Spoilers">
        {switchRow("Show results and standings", showSpoilers, setShowSpoilers)}
        <FieldGroup.SectionFooter>
          <Footer>{SPOILERS_FOOTER}</Footer>
        </FieldGroup.SectionFooter>
      </FieldGroup.Section>
      <FieldGroup.Section title="Live race">
        {switchRow(LIVE_ACTIVITY_LABEL, liveActivity, setLiveActivity)}
        <FieldGroup.SectionFooter>
          <Footer>{LIVE_ACTIVITY_FOOTER}</Footer>
        </FieldGroup.SectionFooter>
      </FieldGroup.Section>
      <FieldGroup.Section title="Alerts">
        {switchRow("Flags and safety car", alerts.flags, (on) => setAlert("flags", on))}
        {switchRow("Favourite driver", alerts.favourite, (on) => setAlert("favourite", on))}
        {switchRow("Race result", alerts.result, (on) => setAlert("result", on))}
        <FieldGroup.SectionFooter>
          <Footer>{ALERTS_FOOTER}</Footer>
        </FieldGroup.SectionFooter>
      </FieldGroup.Section>
      <FieldGroup.Section title="Appearance">
        <AppearancePicker />
        <FieldGroup.SectionFooter>
          <Footer>Automatic follows the system appearance.</Footer>
        </FieldGroup.SectionFooter>
      </FieldGroup.Section>
      <FieldGroup.Section title="Assistant">
        {deleteModelRow()}
        <FieldGroup.SectionFooter>
          <Footer>{`Runs on your phone. ${ASSISTANT_MODEL.label} downloads ${downloadSize(ASSISTANT_MODEL)} once.`}</Footer>
        </FieldGroup.SectionFooter>
      </FieldGroup.Section>
      <FieldGroup.Section title="Tracks">
        <ListItem onPress={openTracks} supportingText="Every circuit on the calendar in 3D">
          View tracks
        </ListItem>
      </FieldGroup.Section>
    </FormContainer>
  );
}

const FOOTER_TEXT_STYLE = { typography: "bodyMedium" } as const;

const styles = StyleSheet.create({
  fill: {
    flex: 1,
  },
});

const useStyles = createThemedStyles(({ colors }) => ({
  // The Material list defaults to its tinted surface; the app background matches the header.
  fieldGroupAndroid: {
    backgroundColor: colors.background,
  },
}));
