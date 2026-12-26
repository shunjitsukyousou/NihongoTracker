import { useQuery } from '@tanstack/react-query';
import { getSlowDownFn } from '../api/insightsApi';

/** When the reading gets slower in a long session. Null without an answer, and without enough long sessions. */
export function useSlowDown({ language, enabled = true }: { language?: string; enabled?: boolean } = {}) {
  const { data } = useQuery({
    queryKey: ['insights', 'slow-down', language],
    queryFn: () => getSlowDownFn(language),
    enabled,
    staleTime: 5 * 60_000,
    meta: { silentError: true },
  });
  return data ?? null;
}
