import type { Meta, StoryObj } from "@storybook/react-native";
import { useState } from "react";
import { fn } from "storybook/test";

import { teamColors } from "@/theme";

import { liveTiming } from "@/mocks/drivers";

import { DriverRow } from "./DriverRow";
import { TimingDetails } from "./TimingDetails";
import { TyreBadge } from "./TyreBadge";

const meta = {
  title: "UI/DriverRow",
  component: DriverRow,
  args: {
    position: 2,
    code: "OKO",
    name: "Okoro",
    teamColor: teamColors.borealis,
    value: "+0.118",
    isFavourite: false,
  },
} satisfies Meta<typeof DriverRow>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Result: Story = {};

export const Favourite: Story = {
  args: {
    position: 12,
    code: "KOV",
    name: "Kovač",
    teamColor: teamColors.fjord,
    value: "+1.032",
    isFavourite: true,
  },
};

export const TimingWithTyre: Story = {
  args: {
    name: undefined,
    value: "+0.412",
    onPress: fn(),
  },
  render: (args) => <DriverRow {...args} trailing={<TyreBadge compound="HARD" />} />,
};

export const Retired: Story = {
  args: {
    position: 20,
    code: "NAS",
    name: undefined,
    teamColor: teamColors.ember,
    value: "DNF",
    retired: true,
    onPress: fn(),
  },
};

export const RetiredFavourite: Story = {
  args: {
    position: 20,
    code: "KOV",
    name: undefined,
    teamColor: teamColors.fjord,
    value: "DNF",
    retired: true,
    isFavourite: true,
    onPress: fn(),
  },
};

export const Expanded: Story = {
  args: {
    name: undefined,
    value: "+0.412",
    expanded: true,
    onPress: fn(),
  },
  render: (args) => (
    <DriverRow
      {...args}
      trailing={<TyreBadge compound="HARD" />}
      renderDetails={() => <TimingDetails {...liveTiming[0].details} />}
    />
  ),
};

export const ExpandedFavourite: Story = {
  args: {
    position: 12,
    code: "KOV",
    name: undefined,
    teamColor: teamColors.fjord,
    value: "+0.844",
    isFavourite: true,
    expanded: true,
    onPress: fn(),
  },
  render: (args) => (
    <DriverRow
      {...args}
      trailing={<TyreBadge compound="MEDIUM" />}
      renderDetails={() => <TimingDetails {...liveTiming[1].details} highlighted />}
    />
  ),
};

export const Toggle: Story = {
  args: {
    name: undefined,
    value: "+0.412",
  },
  render: function ToggleStory(args) {
    const [expanded, setExpanded] = useState(false);

    return (
      <DriverRow
        {...args}
        trailing={<TyreBadge compound="HARD" />}
        expanded={expanded}
        onPress={() => setExpanded((current) => !current)}
        renderDetails={() => <TimingDetails {...liveTiming[0].details} />}
      />
    );
  },
};
