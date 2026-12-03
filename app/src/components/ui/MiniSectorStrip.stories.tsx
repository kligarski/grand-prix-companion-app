import type { Meta, StoryObj } from "@storybook/react-native";
import { useEffect, useState } from "react";

import { MINI_SECTOR_COUNT, mockMiniSectors } from "@/mocks/drivers";

import { MiniSectorStrip } from "./MiniSectorStrip";

const meta = {
  title: "UI/MiniSectorStrip",
  component: MiniSectorStrip,
  args: {
    sectors: mockMiniSectors(10),
  },
} satisfies Meta<typeof MiniSectorStrip>;

export default meta;

type Story = StoryObj<typeof meta>;

export const MidLap: Story = {};

export const LapStart: Story = {
  args: {
    sectors: mockMiniSectors(0),
  },
};

const TICK_MS = 700;

export const Driving: Story = {
  render: function DrivingStory() {
    const [driven, setDriven] = useState(0);

    useEffect(() => {
      const timer = setInterval(() => setDriven((current) => (current + 1) % (MINI_SECTOR_COUNT + 1)), TICK_MS);
      return () => clearInterval(timer);
    }, []);

    return <MiniSectorStrip sectors={mockMiniSectors(driven)} />;
  },
};
