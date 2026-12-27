import { useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Search } from 'lucide-react';
import { getGanttDataFn } from '../../api/trackerApi';
import { useTimezone } from '../../hooks/useTimezone';
import { useTitleMatches } from '../../hooks/useTitleMatches';
import type { DayRange, PeriodName } from '../../utils/period';
import { STATS_TYPES } from '../../utils/statsReport';
import { timelineRange } from '../../utils/timelineRange';
import GanttChart from '../GanttChart';
import DropdownSelect from '../ui/DropdownSelect';
import QueryError from '../ui/QueryError';
import { PageLoader } from '../ui/Spinner';
import PictureButton from '../PictureButton';

const SORTS = {
  'title-asc': 'Alphabetical (A-Z)',
  'title-desc': 'Alphabetical (Z-A)',
  'first-asc': 'First log (oldest)',
  'last-desc': 'Last log (newest)',
  'logs-desc': 'Most logs',
  'time-desc': 'Most time',
  'xp-desc': 'Most XP',
} as const;

interface StatsTimelineProps {
  username: string;
  types: string[];
  /** Only these titles, as the request has them. */
  titles?: string;
  language?: string;
  period: PeriodName;
  range: DayRange;
}

/** A bar for each title from its first to its last log. */
export default function StatsTimeline({ username, types, titles, language, period, range }: StatsTimelineProps) {
  const [sort, setSort] = useState<keyof typeof SORTS>('title-asc');
  const [minLogs, setMinLogs] = useState('');
  const [maxLogs, setMaxLogs] = useState('');
  const [search, setSearch] = useState('');
  const { timezone } = useTimezone();
  const timeFilter = period === 'total' ? 'all' : period === 'today' ? 'custom' : period;
  const [customStart, customEnd] = timeFilter === 'custom' ? [range.from ?? '', range.to ?? ''] : ['', ''];
  const { start, end } = timelineRange(timeFilter, customStart, customEnd);
  const { data, error, isFetching, refetch } = useQuery({
    queryKey: ['gantt', username, timezone, start, end, language, titles],
    queryFn: () => getGanttDataFn(username, { language, timezone, start, end, titles }),
    staleTime: 1000 * 60 * 5,
    placeholderData: keepPreviousData,
  });
  const isTitleMatch = useTitleMatches(search);
  const items = (data ?? []).filter(
    ({ type, mediaId }) => (types.length === STATS_TYPES.length || types.includes(type)) && isTitleMatch(type, mediaId),
  );
  return (
    <section className="surface min-w-0 space-y-4 p-4 sm:p-5" aria-label="Timeline">
      <div className="flex flex-wrap items-center gap-2" data-no-picture>
        <label className="input input-sm w-full sm:w-56">
          <Search className="h-4 w-4 text-base-content/70" aria-hidden="true" />
          <input type="search" aria-label="Search titles" placeholder="Search titles" value={search} onChange={(event) => setSearch(event.target.value)} />
        </label>
        <DropdownSelect aria-label="Order" className="max-w-56" value={sort} onChange={(event) => setSort(event.target.value as keyof typeof SORTS)}>
          {Object.entries(SORTS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </DropdownSelect>
        <input type="number" min={0} className="input input-sm w-28" aria-label="Min logs" placeholder="Min logs" value={minLogs} onChange={(event) => setMinLogs(event.target.value)} />
        <input type="number" min={0} className="input input-sm w-28" aria-label="Max logs" placeholder="Max logs" value={maxLogs} onChange={(event) => setMaxLogs(event.target.value)} />
        {items.length > 0 && <PictureButton title="Timeline" className="ml-auto" />}
      </div>
      {data ? (
        <div data-gantt-root className="relative">
          <GanttChart
            items={items}
            timeFilter={timeFilter}
            selectedType={types.length === 1 ? types[0] : 'all'}
            sortBy={sort}
            minLogs={minLogs}
            maxLogs={maxLogs}
            customStart={customStart}
            customEnd={customEnd}
          />
        </div>
      ) : error ? (
        <QueryError error={error} onRetry={() => void refetch()} retrying={isFetching} />
      ) : (
        <PageLoader />
      )}
    </section>
  );
}
