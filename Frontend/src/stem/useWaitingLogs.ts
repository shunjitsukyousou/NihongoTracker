import { useQuery } from '@tanstack/react-query';
import { isNativeApp } from '../utils/nativeRuntime';
import { stemKeys } from './queryKeys';
import { getWaitingLogs } from './waitingLogs';

/** The STEM logs that wait on the phone for the computer. */
export function useWaitingLogs() {
  const { data = [] } = useQuery({ queryKey: stemKeys.waiting, queryFn: getWaitingLogs, enabled: isNativeApp() });
  return data;
}
