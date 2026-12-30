import { useEffect, useRef } from 'react';

const DELAY = 500;

/** Saves a changed value a moment after the last change, and at once when the user leaves the page. */
export function useDelayedSave<Value>(value: Value, isChanged: boolean, save: (value: Value) => void) {
  const waiting = useRef<(() => void) | null>(null);

  // This cleanup runs before the next one, which forgets the save.
  useEffect(() => () => waiting.current?.(), []);

  useEffect(() => {
    if (!isChanged) return;
    const saveNow = () => {
      waiting.current = null;
      save(value);
    };
    waiting.current = saveNow;
    const timer = setTimeout(saveNow, DELAY);
    return () => {
      clearTimeout(timer);
      waiting.current = null;
    };
  }, [value, isChanged, save]);
}
