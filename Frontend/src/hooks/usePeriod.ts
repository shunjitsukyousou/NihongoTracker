import { useSearchParams } from 'react-router-dom';
import { dayOf } from '../stem/studyDays';
import { useUserDataStore } from '../store/userData';
import { KEEP_SCROLL } from '../utils/keepScroll';
import { completeRange, periodRange, wholePeriod, type DayRange, type PeriodName } from '../utils/period';
import { useTimezone } from './useTimezone';

const NAMES: PeriodName[] = ['today', 'week', 'month', 'year', 'total', 'custom'];

/** The period of a statistics page. The address keeps it, so Back returns to the same page. */
export function usePeriod() {
  const [params, setParams] = useSearchParams();
  const { timezone, dayStartHour } = useTimezone();
  const weekStartsOn = useUserDataStore((state) => state.user?.settings?.weekStartsOn ?? 1);
  const today = dayOf(new Date(), { timezone, dayStartHour, weekStartsOn });
  const period = NAMES.find((name) => name === params.get('period')) ?? 'month';
  const typed = { from: params.get('from') ?? undefined, to: params.get('to') ?? undefined };
  const setPeriod = (name: PeriodName, range: DayRange = {}) =>
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        for (const [key, value] of Object.entries({ period: name, from: range.from, to: range.to }))
          if (value) next.set(key, value);
          else next.delete(key);
        return next;
      },
      KEEP_SCROLL,
    );
  const range = period === 'custom' ? completeRange(typed) : periodRange(period, today, weekStartsOn);
  /** The range for a request, see `wholePeriod`. */
  const requested = period === 'custom' ? range : wholePeriod(period, today, weekStartsOn);
  return { today, period, range, requested, typed, setPeriod };
}
