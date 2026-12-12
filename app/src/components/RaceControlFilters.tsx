import CheckIcon from "@expo/material-symbols/check.xml";
import { SegmentedControl } from "@expo/ui/community/segmented-control";
import { FilterChip, Host, Icon, Text } from "@expo/ui/jetpack-compose";
import { Platform, ScrollView, StyleSheet } from "react-native";

import { RACE_CONTROL_FILTERS, type RaceControlFilter } from "@/api/raceControl";
import { palette, spacing, useTheme } from "@/theme";

const CHIP_ICON_SIZE = 18;

type Props = {
  selected: RaceControlFilter;
  onSelect: (filter: RaceControlFilter) => void;
};

function Segments({ selected, onSelect }: Props) {
  const { scheme } = useTheme();
  return (
    <SegmentedControl
      values={[...RACE_CONTROL_FILTERS]}
      selectedIndex={RACE_CONTROL_FILTERS.indexOf(selected)}
      onChange={(event) => onSelect(RACE_CONTROL_FILTERS[event.nativeEvent.selectedSegmentIndex])}
      appearance={scheme}
      accessibilityLabel="Messages"
      style={styles.segments}
    />
  );
}

function Chips({ selected, onSelect }: Props) {
  const { scheme, colors } = useTheme();
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={styles.chips}
      contentContainerStyle={styles.chipsContent}
    >
      {RACE_CONTROL_FILTERS.map((filter) => (
        <Host key={filter} matchContents colorScheme={scheme}>
          <FilterChip
            selected={filter === selected}
            onClick={() => onSelect(filter)}
            colors={{
              labelColor: colors.text,
              selectedContainerColor: palette.flagYellow,
              selectedLabelColor: palette.black,
              selectedLeadingIconColor: palette.black,
            }}
            border={{ color: filter === selected ? palette.flagYellow : colors.border }}
          >
            {filter === selected ? (
              <FilterChip.LeadingIcon>
                <Icon source={CheckIcon} size={CHIP_ICON_SIZE} />
              </FilterChip.LeadingIcon>
            ) : null}
            <FilterChip.Label>
              <Text maxLines={1} softWrap={false}>
                {filter}
              </Text>
            </FilterChip.Label>
          </FilterChip>
        </Host>
      ))}
    </ScrollView>
  );
}

export const RaceControlFilters = Platform.OS === "ios" ? Segments : Chips;

const styles = StyleSheet.create({
  segments: {
    marginHorizontal: spacing.lg,
    marginBottom: spacing.md,
  },
  chips: {
    flexGrow: 0,
    marginBottom: spacing.sm,
  },
  chipsContent: {
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
  },
});
