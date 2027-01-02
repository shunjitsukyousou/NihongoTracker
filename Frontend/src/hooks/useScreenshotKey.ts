import { useQuery } from '@tanstack/react-query';
import { getScreenshotKeyFn } from '../api/gamePicturesApi';
import { useProgramStatus } from './useProgramStatus';

export const SCREENSHOT_KEY = ['programs', 'screenshot-key'];

/** The key that takes a picture of a linked game. Only the computer with the app has it. */
export function useScreenshotKey() {
  const status = useProgramStatus();
  return useQuery({ queryKey: SCREENSHOT_KEY, queryFn: getScreenshotKeyFn, enabled: Boolean(status), staleTime: 0 });
}
