import { useState } from 'react';
import { MEDIA_TYPE_OPTIONS } from '../utils/logTypes';

const KEY = 'nihongo:search-type';

function saved(): string {
  try {
    const type = localStorage.getItem(KEY);
    return MEDIA_TYPE_OPTIONS.find((option) => option.value === type)?.value ?? 'all';
  } catch {
    return 'all';
  }
}

/** The media type of the search. The search starts with the last choice. */
export function useSearchType() {
  const [type, setType] = useState<string>(saved);
  const choose = (next: string) => {
    setType(next);
    try {
      localStorage.setItem(KEY, next);
    } catch {
      // Without storage, the choice stays for this visit.
    }
  };
  return [type, choose] as const;
}
