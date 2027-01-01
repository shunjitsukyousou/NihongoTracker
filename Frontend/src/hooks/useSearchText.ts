import { useEffect, useRef, useState } from 'react';

const SEARCH_DEBOUNCE_MS = 350;

/** The text of a search field that writes to the address after a pause in the typing. */
export function useSearchText(saved: string, save: (text: string) => void) {
  const [text, setText] = useState(saved);
  const lastWritten = useRef(saved);
  const latestSave = useRef(save);
  useEffect(() => {
    latestSave.current = save;
  }, [save]);

  // Back and Forward can change the query without typing.
  useEffect(() => {
    if (saved !== lastWritten.current) {
      lastWritten.current = saved;
      setText(saved);
    }
  }, [saved]);

  useEffect(() => {
    const trimmed = text.trim();
    if (trimmed === lastWritten.current) return undefined;
    const timer = window.setTimeout(() => {
      lastWritten.current = trimmed;
      latestSave.current(trimmed);
    }, SEARCH_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [text]);

  const clear = () => {
    lastWritten.current = '';
    setText('');
  };
  return { text, setText, clear };
}
