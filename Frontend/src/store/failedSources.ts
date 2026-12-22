import { create } from 'zustand';

interface FailedSources {
  search: string;
  names: string[];
}

/** The media sources that did not answer the last search. */
export const useFailedSources = create<FailedSources>(() => ({ search: '', names: [] }));

export function rememberFailedSources(search: string, headers: unknown) {
  const text = (headers as Record<string, unknown> | undefined)?.['x-failed-sources'];
  useFailedSources.setState({
    search: search.trim(),
    names: typeof text === 'string' ? text.split(',').filter(Boolean) : [],
  });
}
