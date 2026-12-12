import type { Meta, StoryObj } from "@storybook/react-native";
import { ScrollView, StyleSheet } from "react-native";

import { spacing } from "@/theme";

import { RaceControlRow, type RaceControlRowProps } from "./RaceControlRow";

const messages: Omit<RaceControlRowProps, "lap">[] = [
  { kind: "safetyCar", title: "Safety car deployed" },
  { kind: "virtualSafetyCar", title: "Virtual safety car ending" },
  { kind: "yellow", title: "Double yellow, Turn 6", note: "Sector 2 · cleared" },
  { kind: "red", title: "Red flag", note: "Race suspended" },
  { kind: "green", title: "Track clear" },
  { kind: "chequered", title: "Chequered flag" },
  { kind: "warning", title: "#14 OKO: black and white flag", note: "Track limits" },
  { kind: "overtake", title: "Overtake enabled" },
  { kind: "incident", title: "Incident: #27 RUI, #4 BEK", note: "Turn 6 · Causing a collision" },
  { kind: "investigation", title: "#31 NAS investigated", note: "Speeding in the pit lane" },
  { kind: "noAction", title: "#27 RUI, #4 BEK: no action", note: "Turn 6 · Causing a collision" },
  { kind: "penalty", title: "#31 NAS: 5 s time penalty", note: "Speeding in the pit lane" },
  { kind: "deleted", title: "#7 MRE: lap time deleted", note: "Track limits · Turn 4 · Lap 28" },
  { kind: "other", title: "Marshals on track at Turn 6" },
];

const meta = {
  title: "UI/RaceControlRow",
  component: RaceControlRow,
  args: {
    kind: "yellow",
    lap: 34,
    title: "Double yellow, Turn 6",
    note: "Sector 2",
  },
  argTypes: {
    kind: { control: "select", options: messages.map((message) => message.kind) },
  },
} satisfies Meta<typeof RaceControlRow>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const LongText: Story = {
  args: {
    kind: "noAction",
    lap: 43,
    title: "#27 RUI, #4 BEK, #31 NAS, #7 MRE: no action",
    note: "Turn 18 · Gaining an advantage off track, forcing a driver off the track",
  },
};

export const Kinds: Story = {
  render: () => (
    <ScrollView contentContainerStyle={styles.list}>
      {messages.map((message) => (
        <RaceControlRow key={message.kind} {...message} lap={34} />
      ))}
    </ScrollView>
  ),
};

const styles = StyleSheet.create({
  list: {
    gap: spacing.sm,
  },
});
