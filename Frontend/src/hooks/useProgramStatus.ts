import { useQuery } from '@tanstack/react-query';
import { getProgramStatusFn } from '../api/programsApi';

/** What the app on this computer can do with programs. Null in the browser of a phone. */
export function useProgramStatus() {
  const { data } = useQuery({
    queryKey: ['programs', 'status'],
    queryFn: getProgramStatusFn,
    staleTime: Infinity,
    retry: false,
  });
  return data ?? null;
}
