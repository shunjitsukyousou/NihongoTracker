import { useQuery } from '@tanstack/react-query';
import { getDetectedGamesFn } from '../api/programsApi';
import { useProgramStatus } from './useProgramStatus';

/** Games that had the focus but have no linked program. */
export function useDetectedGames() {
  const status = useProgramStatus();
  const { data = [] } = useQuery({
    queryKey: ['programs', 'detected'],
    queryFn: getDetectedGamesFn,
    enabled: Boolean(status?.tracking),
    refetchInterval: 15_000,
  });
  return status?.tracking ? data : [];
}
