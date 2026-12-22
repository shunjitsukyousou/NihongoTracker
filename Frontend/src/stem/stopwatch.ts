import { useEffect, useState } from 'react';

/**
 * A stopwatch stores only moments, so it stays right when the browser stops the timers of a page
 * in the background.
 */
export interface Stopwatch {
  /** The time before the last start, in milliseconds. */
  before: number;
  /** The moment of the last start. Null while it stands still. */
  since: number | null;
}

export const startWatch = (now: number): Stopwatch => ({ before: 0, since: now });

export const watchMs = ({ before, since }: Stopwatch, now: number) =>
  before + (since === null ? 0 : Math.max(0, now - since));

export const pauseWatch = (watch: Stopwatch, now: number): Stopwatch => ({ before: watchMs(watch, now), since: null });

export const resumeWatch = (watch: Stopwatch, now: number): Stopwatch =>
  watch.since === null ? { ...watch, since: now } : watch;

/** Sets the time. A stopwatch that runs continues from it. */
export const setWatch = (watch: Stopwatch, ms: number, now: number): Stopwatch => ({
  before: ms,
  since: watch.since === null ? null : now,
});

/** The whole seconds of a stopwatch. It changes each second while the stopwatch runs. */
export function useWatchSeconds(watch: Stopwatch): number {
  const [now, setNow] = useState(() => Date.now());
  const running = watch.since !== null;
  useEffect(() => {
    setNow(Date.now());
    if (!running) return undefined;
    const timer = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(timer);
  }, [running, watch]);
  return Math.floor(watchMs(watch, now) / 1000);
}
