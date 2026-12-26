import { useState } from 'react';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { getLevelsFn } from '../api/levelsApi';
import { getLogCheckFn, getUntitledLogsFn } from '../api/logCheckApi';
import GapForms from '../components/logCheck/GapForms';
import OddLogs from '../components/logCheck/OddLogs';
import UntitledLogs from '../components/logCheck/UntitledLogs';
import StatsTabs from '../components/stats/StatsTabs';
import PageContainer from '../components/ui/PageContainer';
import QueryError from '../components/ui/QueryError';
import { PageLoader } from '../components/ui/Spinner';
import { useLevels } from '../hooks/useLevels';
import { useAddressFilters } from '../stem/useAddressFilters';
import { numberText } from '../utils/numberText';
import { xpChangeText } from '../utils/xpChange';

const TABS = ['odd', 'gaps', 'titles'] as const;

/** The logs that look like typing errors, the ones that miss an amount, and the ones without a title. */
export default function LogCheckScreen() {
  const { params, set } = useAddressFilters();
  const tab = TABS.find((name) => name === params.get('tab')) ?? 'odd';
  const [filledAt, setFilledAt] = useState<number | null>(null);
  // Each change of a log refreshes the keys with "logs", so this list and the totals stay correct.
  const check = useInfiniteQuery({
    queryKey: ['logs', 'check'],
    queryFn: ({ pageParam }) => getLogCheckFn({ oddAfter: pageParam }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.odd.next ?? undefined,
    meta: { silentError: true },
  });
  const untitled = useInfiniteQuery({
    queryKey: ['logs', 'untitled'],
    queryFn: ({ pageParam }) => getUntitledLogsFn(pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.next ?? undefined,
    meta: { silentError: true },
  });
  // The levels at the start of the visit stay, to compare them at the end.
  const start = useQuery({
    queryKey: ['levelsBeforeCheck'],
    queryFn: getLevelsFn,
    staleTime: Infinity,
    gcTime: 0,
    meta: { silentError: true },
  });
  const levels = useLevels();

  const first = check.data?.pages[0];
  const list = tab === 'titles' ? untitled : check;
  const count = (total: number | undefined) => (total === undefined ? '' : ` (${numberText(total)})`);
  // The saved levels of another page can be older than the start of this one.
  const isCurrent = start.data && levels.data && levels.dataUpdatedAt >= start.dataUpdatedAt;
  const change = isCurrent ? xpChangeText(start.data.total, levels.data.total) : null;
  // A new amount can leave the XP as it was. Say so only after the levels came again.
  const isUnchanged = !change && filledAt !== null && levels.dataUpdatedAt >= filledAt;

  return (
    <PageContainer width="md" className="space-y-5">
      <h1 className="text-2xl font-bold sm:text-3xl">Check your logs</h1>
      <StatsTabs
        label="Kind of check"
        tabs={[
          { id: 'odd', label: `Odd logs${count(first?.odd.total)}` },
          { id: 'gaps', label: `Gaps${count(first?.gaps.total)}` },
          { id: 'titles', label: `No title${count(untitled.data?.pages[0].total)}` },
        ]}
        tab={tab}
        onChange={(next) => set('tab', next === 'odd' ? null : next)}
      />
      <p role="status" className={change || isUnchanged ? 'surface-muted p-3 font-semibold tabular-nums' : 'sr-only'}>
        {change ?? (isUnchanged && 'Your XP and level did not change.')}
      </p>
      {tab === 'gaps' ? (
        <GapForms onFilled={() => setFilledAt((first) => first ?? Date.now())} />
      ) : list.isPending ? (
        <PageLoader />
      ) : list.isError ? (
        <QueryError error={list.error} onRetry={() => void list.refetch()} retrying={list.isFetching} />
      ) : tab === 'titles' ? (
        <UntitledLogs
          groups={untitled.data?.pages.flatMap((page) => page.groups) ?? []}
          hasNextPage={untitled.hasNextPage}
          isFetchingNextPage={untitled.isFetchingNextPage}
          onLoadMore={() => void untitled.fetchNextPage()}
        />
      ) : (
        <OddLogs
          logs={check.data?.pages.flatMap((page) => page.odd.logs) ?? []}
          hasNextPage={check.hasNextPage}
          isFetchingNextPage={check.isFetchingNextPage}
          onLoadMore={() => void check.fetchNextPage()}
        />
      )}
    </PageContainer>
  );
}
