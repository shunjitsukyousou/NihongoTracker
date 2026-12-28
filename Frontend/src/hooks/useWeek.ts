import { useSearchParams } from 'react-router-dom';
import { addDays, dayOf, weekStart } from '../stem/studyDays';
import { useUserDataStore } from '../store/userData';
import { parseDateValue } from '../utils/dateInput';
import { KEEP_SCROLL } from '../utils/keepScroll';
import { useTimezone } from './useTimezone';

/** The week that a page shows, which is `week` in the address. Without it, the page shows this week. */
export function useWeek() {
  const [params, setParams] = useSearchParams();
  const { timezone, dayStartHour } = useTimezone();
  const weekStartsOn = useUserDataStore((state) => state.user?.settings?.weekStartsOn) ?? 1;
  const rule = { timezone, dayStartHour, weekStartsOn };
  const today = dayOf(new Date(), rule);
  const current = weekStart(today, rule);
  const asked = params.get('week') ?? '';
  const from = parseDateValue(asked) && asked < current ? weekStart(asked, rule) : current;
  const setWeek = (day: string) =>
    setParams((old) => {
      const next = new URLSearchParams(old);
      if (day < current) next.set('week', day);
      else next.delete('week');
      return next;
    }, KEEP_SCROLL);
  return { today, from, to: addDays(from, 6), isCurrent: from === current, setWeek };
}
