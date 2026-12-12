import type { TimingEntry } from "@/api/timing";
import type {
  DriverPickerItem,
  DriverTableEntry,
  MiniSectorStatus,
  StandingsTableEntry,
  TimingDetailsData,
} from "@/components/ui";
import { teamColors } from "@/theme";

export const FAVOURITE_CODE = "KOV";

export const qualifyingResults: DriverTableEntry[] = [
  { position: 1, code: "VRN", name: "Varen", teamColor: teamColors.aster, value: "1:29.884" },
  { position: 2, code: "OKO", name: "Okoro", teamColor: teamColors.borealis, value: "+0.118" },
  { position: 3, code: "LIN", name: "Lindqvist", teamColor: teamColors.cobalt, value: "+0.240" },
  { position: 4, code: "SAT", name: "Sato", teamColor: teamColors.borealis, value: "+0.355" },
  { position: 5, code: "MRE", name: "Moreau", teamColor: teamColors.dune, value: "+0.402" },
  { position: 6, code: "HAL", name: "Hale", teamColor: teamColors.cobalt, value: "+0.511" },
  { position: 7, code: "RUI", name: "Ruiz", teamColor: teamColors.ember, value: "+0.638" },
  { position: 8, code: "BEK", name: "Becker", teamColor: teamColors.dune, value: "+0.702" },
  { position: 9, code: "NAS", name: "Nasser", teamColor: teamColors.ember, value: "+0.877" },
  { position: 12, code: "KOV", name: "Kovač", teamColor: teamColors.fjord, value: "+1.032" },
];

export const raceTiming = [
  { position: 1, code: "VRN", teamColor: teamColors.aster, value: "LEADER", tyre: "MEDIUM" },
  { position: 2, code: "OKO", teamColor: teamColors.borealis, value: "+0.412", tyre: "HARD" },
  { position: 3, code: "LIN", teamColor: teamColors.cobalt, value: "+0.655", tyre: "HARD" },
  { position: 4, code: "SAT", teamColor: teamColors.borealis, value: "+0.508", tyre: "MEDIUM" },
  { position: 5, code: "MRE", teamColor: teamColors.dune, value: "+0.731", tyre: "MEDIUM" },
  { position: 6, code: "HAL", teamColor: teamColors.cobalt, value: "+1.204", tyre: "SOFT" },
  { position: 7, code: "RUI", teamColor: teamColors.ember, value: "+0.932", tyre: "HARD" },
  { position: 8, code: "BEK", teamColor: teamColors.dune, value: "+2.118", tyre: "HARD" },
  { position: 12, code: "KOV", teamColor: teamColors.fjord, value: "+0.844", tyre: "MEDIUM" },
] satisfies DriverTableEntry[];

const fullLap: TimingDetailsData = {
  sectors: [
    { label: "S1 30.981", note: "−0.142", status: "sessionBest" },
    { label: "S2 46.702", note: "−0.065", status: "personalBest" },
    { label: "S3 28.874", note: "+0.112", status: "noImprovement" },
  ],
  stats: [
    { value: "1:46.557", label: "Last lap" },
    { value: "1:46.215", label: "Best lap" },
    { value: "1", label: "Pit stop" },
  ],
};

const midLap: TimingDetailsData = {
  sectors: [
    { label: "S1 31.204", note: "+0.188", status: "noImprovement" },
    { label: "S2 46.913", note: "−0.031", status: "personalBest" },
    { label: "S3 —", status: "inProgress" },
  ],
  stats: [
    { value: "1:47.102", label: "Last lap" },
    { value: "1:46.630", label: "Best lap" },
    { value: "2", label: "Pit stops" },
  ],
};

const lapStart: TimingDetailsData = {
  sectors: [
    { label: "S1 —", status: "inProgress" },
    { label: "S2 —", status: "none" },
    { label: "S3 —", status: "none" },
  ],
  stats: [
    { value: "1:47.940", label: "Last lap" },
    { value: "1:47.003", label: "Best lap" },
  ],
};

const retiredLap: TimingDetailsData = {
  sectors: [
    { label: "S1 31.402", note: "+0.421", status: "noImprovement" },
    { label: "S2 —", status: "none" },
    { label: "S3 —", status: "none" },
  ],
  stats: [
    { value: "1:48.311", label: "Last lap" },
    { value: "1:47.506", label: "Best lap" },
    { value: "1", label: "Pit stop" },
  ],
};

export const MINI_SECTOR_COUNT = 24;

const MINI_SECTOR_PATTERN: MiniSectorStatus[] = [
  "sessionBest",
  "personalBest",
  "noImprovement",
  "noImprovement",
  "personalBest",
  "noImprovement",
  "sessionBest",
  "noImprovement",
  "personalBest",
  "noImprovement",
  "noImprovement",
  "personalBest",
];

export function mockMiniSectors(driven: number): MiniSectorStatus[] {
  return Array.from({ length: MINI_SECTOR_COUNT }, (_, index) =>
    index < driven ? MINI_SECTOR_PATTERN[index % MINI_SECTOR_PATTERN.length] : "none",
  );
}

export const liveTiming: TimingEntry[] = [
  ...raceTiming.map((entry, index) => ({
    ...entry,
    name: qualifyingResults.find((result) => result.code === entry.code)?.name,
    tyreLaps: 8 + index * 2,
    miniSectors: mockMiniSectors([MINI_SECTOR_COUNT, 16, 2][index % 3] - (index % 2)),
    details: [fullLap, midLap, lapStart][index % 3],
  })),
  { position: 20, code: "NAS", teamColor: teamColors.ember, value: "DNF", retired: true, details: retiredLap },
];

export const driverStandings: StandingsTableEntry[] = [
  { id: "VRN", position: 1, title: "A. Varen", subtitle: "Team Aster", teamColor: teamColors.aster, points: 264 },
  { id: "OKO", position: 2, title: "M. Okoro", subtitle: "Team Borealis", teamColor: teamColors.borealis, points: 241 },
  { id: "LIN", position: 3, title: "J. Lindqvist", subtitle: "Team Cobalt", teamColor: teamColors.cobalt, points: 198 },
  { id: "SAT", position: 4, title: "K. Sato", subtitle: "Team Borealis", teamColor: teamColors.borealis, points: 176 },
  { id: "MRE", position: 5, title: "D. Moreau", subtitle: "Team Dune", teamColor: teamColors.dune, points: 131 },
  { id: "KOV", position: 9, title: "E. Kovač", subtitle: "Team Fjord", teamColor: teamColors.fjord, points: 64 },
];

export const constructorStandings: StandingsTableEntry[] = [
  { id: "aster", position: 1, title: "Team Aster", teamColor: teamColors.aster, points: 402 },
  { id: "borealis", position: 2, title: "Team Borealis", teamColor: teamColors.borealis, points: 389 },
  { id: "cobalt", position: 3, title: "Team Cobalt", teamColor: teamColors.cobalt, points: 344 },
  { id: "dune", position: 4, title: "Team Dune", teamColor: teamColors.dune, points: 201 },
];

export const pickerDrivers: DriverPickerItem[] = [
  { code: "VRN", name: "A. Varen", team: "Aster", teamColor: teamColors.aster },
  { code: "OKO", name: "M. Okoro", team: "Borealis", teamColor: teamColors.borealis },
  { code: "LIN", name: "J. Lindqvist", team: "Cobalt", teamColor: teamColors.cobalt },
  { code: "SAT", name: "K. Sato", team: "Borealis", teamColor: teamColors.borealis },
  { code: "MRE", name: "D. Moreau", team: "Dune", teamColor: teamColors.dune },
  { code: "HAL", name: "T. Hale", team: "Cobalt", teamColor: teamColors.cobalt },
  { code: "RUI", name: "P. Ruiz", team: "Ember", teamColor: teamColors.ember },
  { code: "BEK", name: "L. Becker", team: "Dune", teamColor: teamColors.dune },
  { code: "KOV", name: "E. Kovač", team: "Fjord", teamColor: teamColors.fjord },
  { code: "NAS", name: "R. Nasser", team: "Ember", teamColor: teamColors.ember },
];
