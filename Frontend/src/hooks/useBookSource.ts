import { useState } from 'react';

export type BookSource = 'auto' | 'open-library' | 'google-books';

const KEY = 'nihongo:book-source';

function saved(): BookSource {
  try {
    const source = localStorage.getItem(KEY);
    return source === 'open-library' || source === 'google-books' ? source : 'auto';
  } catch {
    return 'auto';
  }
}

/** The source of a book search. All forms start with the last choice. */
export function useBookSource() {
  const [source, setSource] = useState(saved);
  const choose = (next: BookSource) => {
    setSource(next);
    try {
      localStorage.setItem(KEY, next);
    } catch {
      /* The next form starts with the automatic choice again. */
    }
  };
  return [source, choose] as const;
}
