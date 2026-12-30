import { getDayKeyInTimezone, shiftByDayStart } from '../utils/timezone';
import { useTimezone } from './useTimezone';

/** The day of the user now (YYYY-MM-DD), with the hour that starts it, and the rule for other days. */
export function useToday() {
  const { timezone, dayStartHour } = useTimezone();
  return { today: getDayKeyInTimezone(shiftByDayStart(new Date(), dayStartHour), timezone), zone: { timezone, dayStartHour } };
}
