import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { getImmersionListFn } from '../api/trackerApi';
import { useUserDataStore } from '../store/userData';
import { mediaSelectionKey } from '../utils/immersionList';

/** The titles of the owner that have a log, by their keys. The title with the newest log comes first. */
export function useOwnTitles(isNeeded = true) {
  const username = useUserDataStore((state) => state.user?.username);
  const query = useQuery({
    queryKey: ['ImmersionList', username],
    queryFn: () => getImmersionListFn(username!),
    enabled: Boolean(isNeeded && username),
  });
  const { data } = query;
  const titles = useMemo(() => {
    const logged = Object.values(data ?? {}).flat().filter((title) => (title.logCount ?? 0) > 0);
    const newest = logged.sort((a, b) => String(b.lastLogDate ?? '').localeCompare(String(a.lastLogDate ?? '')));
    return new Map(newest.map((title) => [mediaSelectionKey(title), title]));
  }, [data]);
  return { ...query, titles };
}
