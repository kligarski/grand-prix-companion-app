import type { Meta, StoryObj } from "@storybook/react-native";
import { fn } from "storybook/test";

import { teamColors } from "@/theme";

import { PinnedDriverRow } from "./PinnedDriverRow";

const meta = {
  title: "UI/PinnedDriverRow",
  component: PinnedDriverRow,
  args: {
    position: 12,
    code: "KOV",
    name: "Kovač",
    teamColor: teamColors.fjord,
    value: "+0.844",
    tyre: "MEDIUM",
    tyreLaps: 22,
    onPress: fn(),
  },
} satisfies Meta<typeof PinnedDriverRow>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const HardTyre: Story = {
  args: {
    tyre: "HARD",
    tyreLaps: 1,
  },
};

export const Retired: Story = {
  args: {
    value: "DNF",
    tyre: undefined,
    tyreLaps: undefined,
    retired: true,
  },
};
