import { useQuery } from '@tanstack/react-query';
import { getStemLogsFn } from '../api/stemApi';
import { useTimezone } from '../hooks/useTimezone';
import { useUserDataStore } from '../store/userData';
import { stemKeys } from './queryKeys';
import { weekFilter } from './filters';
import { studyNumbers } from './studyDays';

/** The numbers of today and of this week. */
export function useStudyNumbers() {
  const { timezone, dayStartHour } = useTimezone();
  const weekStartsOn = useUserDataStore((state) => state.user?.settings?.weekStartsOn ?? 1);
  const rule = { timezone, dayStartHour, weekStartsOn };
  const now = new Date();
  const filter = weekFilter(rule);
  const query = useQuery({ queryKey: stemKeys.logs(filter), queryFn: () => getStemLogsFn(filter) });
  return { query, numbers: query.data && studyNumbers(query.data.logs, now, rule) };
}
