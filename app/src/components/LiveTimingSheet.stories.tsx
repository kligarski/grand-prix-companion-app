import type { Meta, StoryObj } from "@storybook/react-native";

import { FAVOURITE_CODE, liveTiming } from "@/mocks/drivers";

import { LiveTimingSheet } from "./LiveTimingSheet";

const meta = {
  title: "Live/LiveTimingSheet",
  component: LiveTimingSheet,
  args: {
    entries: liveTiming,
    favouriteCode: FAVOURITE_CODE,
  },
} satisfies Meta<typeof LiveTimingSheet>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const NoFavourite: Story = {
  args: {
    favouriteCode: undefined,
  },
};
