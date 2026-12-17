/** A broadcast delay in whole seconds: "8 s", and from a minute up "1:05" or "15:00". */
export function formatDelay(seconds: number): string {
  if (seconds < 60) return `${seconds} s`;
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}
