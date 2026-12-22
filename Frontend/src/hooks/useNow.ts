import { useEffect, useState } from 'react';

/** The current moment. It changes while a clock runs, and at once with another `state`. */
export default function useNow(running: boolean, state: unknown) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    setNow(Date.now());
    if (!running) return undefined;
    const timer = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(timer);
  }, [running, state]);
  return now;
}
