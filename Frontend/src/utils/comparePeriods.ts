export type PresetId =
  | "monthVsLastYear"
  | "monthVsLastMonth"
  | "quarterVsLastQuarter"
  | "quarterVsLastYear"
  | "yearVsLastYear"
  | "custom";

export const PRESET_LABELS: Record<PresetId, string> = {
  monthVsLastYear: "This month vs same month last year",
  monthVsLastMonth: "This month vs last month",
  quarterVsLastQuarter: "This quarter vs last quarter",
  quarterVsLastYear: "This quarter vs same quarter last year",
  yearVsLastYear: "This year vs last year",
  custom: "Custom periods",
};

export const PRESETS: PresetId[] = [
  "monthVsLastYear",
  "monthVsLastMonth",
  "quarterVsLastQuarter",
  "quarterVsLastYear",
  "yearVsLastYear",
  "custom",
];

export function toUtc(key: string): Date {
  const [year, month, day] = key.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day));
}

function toKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function keyFrom(year: number, monthIndex: number, day: number): string {
  return toKey(new Date(Date.UTC(year, monthIndex, day)));
}

function daysInMonth(year: number, monthIndex: number): number {
  return new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
}

function addDays(key: string, days: number): string {
  const date = toUtc(key);
  date.setUTCDate(date.getUTCDate() + days);
  return toKey(date);
}

function dayOffset(from: string, to: string): number {
  return Math.round((toUtc(to).getTime() - toUtc(from).getTime()) / 86400000);
}

/** Clamp a day to the length of a month, so a 31st maps to the 30th. */
function sameDayInMonth(year: number, monthIndex: number, day: number): string {
  const normalized = new Date(Date.UTC(year, monthIndex, 1));
  const y = normalized.getUTCFullYear();
  const m = normalized.getUTCMonth();
  return keyFrom(y, m, Math.min(day, daysInMonth(y, m)));
}

export interface PeriodPair {
  aStart: string;
  aEnd: string;
  bStart: string;
  bEnd: string;
}

/**
 * Presets compare periods to date: both periods cover the same number of days.
 * A partial current period is then compared fairly with a finished period.
 */
export function presetPeriods(
  preset: Exclude<PresetId, "custom">,
  today: string,
): PeriodPair {
  const date = toUtc(today);
  const year = date.getUTCFullYear();
  const month = date.getUTCMonth();
  const day = date.getUTCDate();
  const monthStart = keyFrom(year, month, 1);
  const quarterStart = keyFrom(year, Math.floor(month / 3) * 3, 1);

  const sameLength = (start: string, baseStart: string) =>
    addDays(baseStart, dayOffset(start, today));

  switch (preset) {
    case "monthVsLastYear":
      return {
        aStart: monthStart,
        aEnd: today,
        bStart: keyFrom(year - 1, month, 1),
        bEnd: sameDayInMonth(year - 1, month, day),
      };
    case "monthVsLastMonth":
      return {
        aStart: monthStart,
        aEnd: today,
        bStart: keyFrom(year, month - 1, 1),
        bEnd: sameDayInMonth(year, month - 1, day),
      };
    case "quarterVsLastQuarter": {
      const quarterMonth = Math.floor(month / 3) * 3;
      const base = keyFrom(year, quarterMonth - 3, 1);
      const end = sameLength(quarterStart, base);
      const lastDay = addDays(quarterStart, -1);
      return {
        aStart: quarterStart,
        aEnd: today,
        bStart: base,
        bEnd: end > lastDay ? lastDay : end,
      };
    }
    case "quarterVsLastYear": {
      const quarterMonth = Math.floor(month / 3) * 3;
      const base = keyFrom(year - 1, quarterMonth, 1);
      const end = sameLength(quarterStart, base);
      return { aStart: quarterStart, aEnd: today, bStart: base, bEnd: end };
    }
    case "yearVsLastYear":
      return {
        aStart: keyFrom(year, 0, 1),
        aEnd: today,
        bStart: keyFrom(year - 1, 0, 1),
        bEnd: sameDayInMonth(year - 1, month, day),
      };
  }
}

/** The change in percent with one decimal. Null when the older value is missing or 0. */
export function percentChange(current: number | null, previous: number | null): number | null {
  if (current === null || !previous) return null;
  return Math.round(((current - previous) / previous) * 1000) / 10;
}
