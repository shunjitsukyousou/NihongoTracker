import { useQuery } from '@tanstack/react-query';
import { getBreaksFn } from '../api/breaksApi';
import { useProgramStatus } from './useProgramStatus';

export const BREAKS_KEY = ['breaks'];

/** The study time without a break. The browser of a phone gets nothing, because its timer is not on this computer. */
export function useBreaks({ enabled = true, every }: { enabled?: boolean; every: number }) {
  const onComputer = useProgramStatus() !== null;
  const { data } = useQuery({
    queryKey: BREAKS_KEY,
    queryFn: getBreaksFn,
    enabled: enabled && onComputer,
    refetchInterval: every,
    // The message can start a break while the window is hidden.
    refetchIntervalInBackground: true,
    meta: { silentError: true },
  });
  return data ?? null;
}
