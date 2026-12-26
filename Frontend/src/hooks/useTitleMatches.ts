import { useCallback } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { getTitleMatchesFn } from '../api/trackerApi';

/**
 * Tells which titles match the text of a filter. The server compares them, because it knows all
 * names of a title and all forms of the characters. Until the first answer, all titles match.
 */
export function useTitleMatches(search: string) {
  const text = search.trim();
  const { data } = useQuery({
    queryKey: ['titleMatches', text],
    queryFn: async () => new Set(await getTitleMatchesFn(text)),
    enabled: Boolean(text),
    placeholderData: keepPreviousData,
  });
  const matches = text ? data : undefined;
  return useCallback((type: string, mediaId: string) => matches?.has(`${type}:${mediaId}`) ?? true, [matches]);
}
