import type { Meta, StoryObj } from "@storybook/react-native";
import { useState } from "react";

import { FAVOURITE_CODE, liveTiming, qualifyingResults } from "@/mocks/drivers";

import { DriverTable } from "./DriverTable";
import { TimingDetails } from "./TimingDetails";

const meta = {
  title: "UI/DriverTable",
  component: DriverTable,
  args: {
    entries: qualifyingResults,
    favouriteCode: FAVOURITE_CODE,
    limit: 3,
    showNames: true,
  },
} satisfies Meta<typeof DriverTable>;

export default meta;

type Story = StoryObj<typeof meta>;

export const ResultsCard: Story = {};

export const FullResults: Story = {
  args: {
    limit: undefined,
  },
};

export const NoFavourite: Story = {
  args: {
    favouriteCode: undefined,
  },
};

export const LiveTiming: Story = {
  args: {
    entries: liveTiming,
    limit: undefined,
    showNames: false,
  },
  render: function LiveTimingStory(args) {
    const [expandedCode, setExpandedCode] = useState<string | undefined>("OKO");

    return (
      <DriverTable
        {...args}
        entries={liveTiming}
        expandedCode={expandedCode}
        onEntryPress={(entry) => setExpandedCode((current) => (current === entry.code ? undefined : entry.code))}
        renderDetails={(entry) => <TimingDetails {...entry.details} highlighted={entry.code === args.favouriteCode} />}
      />
    );
  },
};
