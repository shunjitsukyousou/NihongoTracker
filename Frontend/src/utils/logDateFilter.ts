import { formatDateValue } from './dateInput';
import { dayText, wholePeriod } from './period';
import { dayMoments } from '../stem/studyDays';

export type LogDateFilter = 'all' | 'today' | 'week' | 'month' | 'year' | 'custom';

interface DateFilterRule {
  /** The day of the user now, see `useToday`. */
  today: string;
  zone: { timezone: string; dayStartHour: number };
  weekStartsOn: number;
}

/** The first and the last moment of a filter for logs. The calendar gives the days of `custom` in the time of the browser. */
export function logDateRange(
  filter: LogDateFilter,
  custom: { start?: Date; end?: Date },
  { today, zone, weekStartsOn }: DateFilterRule,
): { startDate: Date; endDate: Date } | null {
  const { from, to } =
    filter === 'custom'
      ? { from: custom.start && formatDateValue(custom.start), to: custom.end && formatDateValue(custom.end) }
      : wholePeriod(filter === 'all' ? 'total' : filter, today, weekStartsOn);
  if (!from || !to) return null;
  return {
    startDate: new Date(dayMoments(from, zone).from),
    // The request of the logs includes its end.
    endDate: new Date(Date.parse(dayMoments(to, zone).to) - 1),
  };
}

/** A day of the calendar in words. The time zone of the user must not move it. */
export const pickedDayText = (date: Date) => dayText(formatDateValue(date));
