import { useQuery } from '@tanstack/react-query';
import { getImmersionListFn } from '../api/trackerApi';
import { useUserDataStore } from '../store/userData';
import type { IImmersionList, IMediaDocument } from '../types';
import { getMediaStatus, mediaSelectionKey, type StatusFilter } from '../utils/immersionList';

/** The status of a title in the list of the owner. It is null for a title outside the list, and undefined before the list loads. */
export function useListedStatus({ type, contentId }: Pick<IMediaDocument, 'type' | 'contentId'>): StatusFilter | null | undefined {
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
  return data;
}

/** The status of each title that is in the list of the owner, by `mediaSelectionKey`. */
export function useListedStatuses(): ReadonlyMap<string, StatusFilter> | undefined {
  const username = useUserDataStore((state) => state.user?.username);
  const { data } = useQuery({
    queryKey: ['ImmersionList', username],
    queryFn: () => getImmersionListFn(username!),
    enabled: Boolean(username),
    staleTime: 30 * 1000,
    select: statusesOf,
  });
  return data;
}

const statusesOf = (list: IImmersionList) =>
  new Map((Object.values(list).flat() as IMediaDocument[]).map((title) => [mediaSelectionKey(title), getMediaStatus(title)]));
