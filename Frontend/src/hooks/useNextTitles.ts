import { useQuery } from '@tanstack/react-query';
import { getNextInSeriesFn, getUpNextFn, nextInSeriesKey, UP_NEXT_KEY, type NextTitle } from '../api/upNextApi';
import { nextChoices } from '../utils/nextTitles';

/** What to start after a title. Without internet, only the planned titles are there. */
export function useNextTitles(finished: Pick<NextTitle, 'type' | 'contentId'> | null | undefined) {
  const upNext = useQuery({ queryKey: UP_NEXT_KEY, queryFn: getUpNextFn, staleTime: 0, meta: { silentError: true } });
  const series = useQuery({
    queryKey: finished ? nextInSeriesKey(finished) : [...UP_NEXT_KEY, null],
    queryFn: () => getNextInSeriesFn(finished!),
    enabled: Boolean(finished),
    meta: { silentError: true },
  });
  return finished ? nextChoices(finished, upNext.data?.titles ?? [], series.data ?? []) : [];
}
