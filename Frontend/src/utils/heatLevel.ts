/** The strength of a day in a calendar, from 0 for nothing to 4 for the most. */
export function heatLevel(value: number, highest: number): number {
  if (value <= 0) return 0;
  const part = value / highest;
  if (part >= 0.8) return 4;
  if (part >= 0.55) return 3;
  return part >= 0.3 ? 2 : 1;
}
