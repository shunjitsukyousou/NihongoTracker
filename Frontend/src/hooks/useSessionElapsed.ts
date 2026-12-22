import { sessionElapsedMs, type ImmersionSession } from '../native/sessionTimer';
import useNow from './useNow';

/** Return the elapsed session seconds. Update every second while the timer runs. */
export default function useSessionElapsed(state: ImmersionSession | null) {
  const now = useNow(Boolean(state?.runningSince), state);

  return state ? Math.floor(sessionElapsedMs(state, now) / 1000) : 0;
}

export function formatSessionTime(totalSeconds: number) {
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const pad = (value: number) => String(value).padStart(2, '0');
  return hours > 0
    ? `${hours}:${pad(minutes)}:${pad(seconds)}`
    : `${minutes}:${pad(seconds)}`;
}
