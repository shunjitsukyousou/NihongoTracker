import { useTimezone } from './useTimezone';
import {
  formatDateInTimezone,
  formatRelativeDateInTimezone,
  getCurrentTimeInTimezone,
  getDayBoundsInTimezone,
  getLocale,
} from '../utils/timezone';

export function useDateFormatting() {
  const { timezone } = useTimezone();

  const formatDate = (
    date: Date | string,
    options?: Intl.DateTimeFormatOptions
  ) => formatDateInTimezone(date, timezone, options);

  const formatRelativeDate = (date: Date | string) =>
    formatRelativeDateInTimezone(date, timezone);

  const getCurrentTime = () => getCurrentTimeInTimezone(timezone);

  const getDayBounds = (date: Date | string) =>
    getDayBoundsInTimezone(date, timezone);

  const formatDateOnly = (date: Date | string) =>
    formatDateInTimezone(date, timezone, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });

  const formatDateTime = (date: Date | string) =>
    formatDateInTimezone(date, timezone, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      timeZoneName: 'short',
    });

  const formatTime = (date: Date | string) =>
    formatDateInTimezone(date, timezone, {
      hour: '2-digit',
      minute: '2-digit',
    });

  const formatNumber = (value: number, options?: Intl.NumberFormatOptions) => {
    try {
      return new Intl.NumberFormat(getLocale(), options).format(
        value
      );
    } catch {
      return new Intl.NumberFormat('en', options).format(value);
    }
  };

  return {
    timezone,
    formatNumber,
    formatDate,
    formatRelativeDate,
    getCurrentTime,
    getDayBounds,
    formatDateOnly,
    formatDateTime,
    formatTime,
  };
}
