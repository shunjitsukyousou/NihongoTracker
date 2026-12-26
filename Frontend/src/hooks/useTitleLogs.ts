import { useQuery } from '@tanstack/react-query';
import { getUserLogsFn } from '../api/trackerApi';
import type { IMediaDocument } from '../types';

/** All logs of one title. */
export function useTitleLogs(
  username: string | undefined,
  media: Pick<IMediaDocument, 'contentId' | 'type'> | undefined,
  isNeeded = true,
) {
  return useQuery({
    queryKey: [username, 'logs', 'media', media?.contentId, media?.type],
    queryFn: () => getUserLogsFn(username!, { mediaId: media!.contentId, type: media!.type, limit: 0, page: 1 }),
    enabled: Boolean(isNeeded && username && media?.contentId && media.type),
    staleTime: 10 * 60 * 1000,
    gcTime: 15 * 60 * 1000,
  });
}
