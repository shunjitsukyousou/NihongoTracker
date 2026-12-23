import { formatDateValue } from './dateInput';

/** The first and the last day of the timeline of titles. Its weeks start on Monday. */
export function timelineRange(
  period: 'week' | 'month' | 'year' | 'all' | 'custom',
  customStart = '',
  customEnd = '',
): { start?: string; end?: string } {
  const now = new Date();
  const [year, month, day] = [now.getFullYear(), now.getMonth(), now.getDate()];
  const range = (start: Date, end: Date) => ({ start: formatDateValue(start), end: formatDateValue(end) });
  switch (period) {
    case 'all':
      return {};
    case 'week': {
      const monday = day - ((now.getDay() + 6) % 7);
      return range(new Date(year, month, monday), new Date(year, month, monday + 6));
    }
    case 'month':
      return range(new Date(year, month, 1), new Date(year, month + 1, 0));
    case 'year':
      return range(new Date(year, 0, 1), new Date(year, 11, 31));
    case 'custom':
      return { start: customStart || undefined, end: customEnd || undefined };
  }
}
