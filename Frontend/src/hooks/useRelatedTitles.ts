import { useQuery } from '@tanstack/react-query';
import { getRelatedTitlesFn } from '../api/mediaSocialApi';
import type { IMediaDocument } from '../types';

/** What AniList or VNDB says about a title: its facts, relations, and recommendations. */
export function useRelatedTitles(type: IMediaDocument['type'], contentId: string) {
  return useQuery({
    queryKey: ['relatedTitles', type, contentId],
    queryFn: () => getRelatedTitlesFn(type, contentId),
    staleTime: 60 * 60 * 1000,
    // The page shows the failure with a retry action.
    retry: false,
    meta: { silentError: true },
  });
}
