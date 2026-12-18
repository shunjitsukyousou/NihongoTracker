import { useQuery } from '@tanstack/react-query';
import { getProgramStatusFn } from '../api/programsApi';
import { isMobileApp } from '../utils/nativeRuntime';

/** What the app on this computer can do with programs. Null on the phone and in other browsers. */
export function useProgramStatus() {
  const { data } = useQuery({
    queryKey: ['programs', 'status'],
    queryFn: getProgramStatusFn,
    enabled: !isMobileApp(),
    staleTime: Infinity,
    retry: false,
    meta: { persist: false },
  });
  return data ?? null;
}
