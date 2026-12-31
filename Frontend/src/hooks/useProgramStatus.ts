import { useQuery } from '@tanstack/react-query';
import { getProgramStatusFn } from '../api/programsApi';

export const useProgramStatusQuery = () =>
  useQuery({
    queryKey: ['programs', 'status'],
    queryFn: getProgramStatusFn,
    staleTime: Infinity,
    retry: false,
  });

/** What the app on this computer can do with programs. Null in the browser of a phone. */
export const useProgramStatus = () => useProgramStatusQuery().data ?? null;
