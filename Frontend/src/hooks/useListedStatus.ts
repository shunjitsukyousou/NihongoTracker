import { useQuery } from '@tanstack/react-query';
import { getImmersionListFn } from '../api/trackerApi';
import { useUserDataStore } from '../store/userData';
import type { IMediaDocument } from '../types';
import { getMediaStatus, type StatusFilter } from '../utils/immersionList';

/** The status of a title in the list of the owner, or null for a title that is not in the list. */
export function useListedStatus({ type, contentId }: Pick<IMediaDocument, 'type' | 'contentId'>): StatusFilter | null {
  const username = useUserDataStore((state) => state.user?.username);
  const { data } = useQuery({
    queryKey: ['ImmersionList', username],
    queryFn: () => getImmersionListFn(username!),
    enabled: Boolean(username),
    staleTime: 30 * 1000,
    select: (list) => {
      const titles: IMediaDocument[] = list[type as keyof typeof list] ?? [];
      const title = titles.find((other) => other.contentId === contentId);
      return title ? getMediaStatus(title) : null;
    },
  });
  return data ?? null;
}
