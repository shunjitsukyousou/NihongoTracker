import { useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { ListFilter } from 'lucide-react';
import { useOutletContext } from 'react-router-dom';
import { getUserStatsFn } from '../api/trackerApi';
import ImmersionListStats from '../components/ImmersionListStats';
import InsightsSection from '../components/insights/InsightsSection';
import PeriodPicker from '../components/PeriodPicker';
import StatsFilters from '../components/stats/StatsFilters';
import StatsOverview from '../components/stats/StatsOverview';
import StatsReading from '../components/stats/StatsReading';
import StatsTimeline from '../components/stats/StatsTimeline';
import StatsLanguageSwitcher from '../components/StatsLanguageSwitcher';
import Button from '../components/ui/Button';
import QueryError from '../components/ui/QueryError';
import { PageLoader } from '../components/ui/Spinner';
import { usePeriod } from '../hooks/usePeriod';
import { useTimezone } from '../hooks/useTimezone';
import { useAddressFilters } from '../stem/useAddressFilters';
import { useStatsLanguage } from '../store/statsLanguage';
import type { OutletProfileContextType } from '../types';
import type { DayRange, PeriodName } from '../utils/period';
import { countFilters, NO_FILTERS } from '../utils/statsFilters';
import { previousRange, STATS_TYPES, type TypeStats } from '../utils/statsReport';

const TABS = [
  { id: 'overview', label: 'Overview' },
  { id: 'reading', label: 'Reading' },
  { id: 'timeline', label: 'Timeline' },
  { id: 'list', label: 'Immersion list', shortLabel: 'List' },
  { id: 'insights', label: 'Insights' },
] as const;

const PREVIOUS_NAMES: Partial<Record<PeriodName, string>> = { week: 'last week', month: 'last month', year: 'last year' };

/** The language statistics. With `hasChoices` false, the page around it chooses the language and the period. */
export default function StatsScreen({ hasChoices = true }: { hasChoices?: boolean }) {
  const { username } = useOutletContext<OutletProfileContextType>();
  const { params, set } = useAddressFilters();
  const tab = TABS.find(({ id }) => id === params.get('tab'))?.id ?? 'overview';
  const [filters, setFilters] = useState(NO_FILTERS);
  const [showsFilters, setShowsFilters] = useState(false);
  const { today, period, range, typed, setPeriod } = usePeriod();
  const { timezone, dayStartHour } = useTimezone();
  const language = useStatsLanguage();
  /** The list and the insights have choices of their own. */
  const hasFilters = tab !== 'list' && tab !== 'insights';
  const hasReport = tab === 'overview' || tab === 'reading';
  const tags = {
    includedTags: filters.includedTags.join(',') || undefined,
    excludedTags: filters.excludedTags.join(',') || undefined,
  };
  const reportQuery = ({ from, to }: DayRange) => {
    const request = { language, timezone, dayStartHour, start: from, end: to, ...tags };
    return { queryKey: ['user-stats', username, request], queryFn: () => getUserStatsFn(username, request) };
  };
  // A period that ends today has no last day, so logs of later today count too.
  const { data, error, isFetching, refetch } = useQuery({
    ...reportQuery(period === 'custom' ? range : { from: range.from }),
    enabled: hasReport,
    placeholderData: keepPreviousData,
  });
  const before = previousRange(period, range);
  const { data: previous } = useQuery({
    ...reportQuery(before ?? {}),
    enabled: tab === 'overview' && before !== null,
  });

  const isChosen = ({ type }: { type: string }) => filters.types.includes(type);
  const chosenStats = (stats: TypeStats[]) => STATS_TYPES.flatMap((type) => stats.filter((own) => own.type === type)).filter(isChosen);
  const filterCount = countFilters(filters);
  const shared = data && {
    stats: chosenStats(data.statsByType),
    from: range.from,
    to: range.to ?? today,
    dayCount: data.totals.dayCount,
    onlyImmersedDays: filters.onlyImmersedDays,
  };
  return (
    <div className="space-y-5">
      <div
        className="tabs tabs-border flex-nowrap border-b border-base-300"
        role="group"
        aria-label="Part of the statistics"
      >
        {TABS.map(({ id, label, ...tabNames }) => (
          <button
            key={id}
            type="button"
            aria-pressed={tab === id}
            className={tab === id ? 'tab tab-active flex-auto px-1 font-semibold whitespace-nowrap sm:flex-none sm:px-3' : 'tab flex-auto px-1 font-medium whitespace-nowrap text-base-content/70 sm:flex-none sm:px-3'}
            onClick={() => set('tab', id === 'overview' ? null : id)}
          >
            {'shortLabel' in tabNames ? (
              <>
                <span className="sm:hidden">{tabNames.shortLabel}</span>
                <span className="hidden sm:inline">{label}</span>
              </>
            ) : (
              label
            )}
          </button>
        ))}
      </div>
      {(hasChoices || hasFilters) && (
        <div className="flex flex-wrap items-center gap-2">
          {hasFilters && hasChoices && <PeriodPicker asButtons period={period} range={typed} onChange={setPeriod} />}
          {hasFilters && (
            <Button size="sm" appearance="outline" aria-expanded={showsFilters} onClick={() => setShowsFilters(!showsFilters)}>
              <ListFilter className="h-4 w-4" aria-hidden="true" />
              Filters{filterCount > 0 && ` (${filterCount})`}
            </Button>
          )}
          {hasChoices && <StatsLanguageSwitcher className="sm:ml-auto" />}
        </div>
      )}
      {hasFilters && showsFilters && (
        <StatsFilters values={filters} onChange={setFilters} username={username} onlyTypes={tab === 'timeline'} />
      )}
      {hasReport &&
        (!data || !shared ? (
          error ? (
            <QueryError error={error} onRetry={() => void refetch()} retrying={isFetching} />
          ) : (
            <PageLoader />
          )
        ) : tab === 'overview' ? (
          <StatsOverview
            {...shared}
            previous={before && previous ? { stats: chosenStats(previous.statsByType), name: PREVIOUS_NAMES[period]! } : undefined}
          />
        ) : (
          <StatsReading
            {...shared}
            speeds={(data.readingSpeedData ?? []).filter(isChosen)}
            difficulties={(data.readingSpeedByDifficultyData ?? []).filter(isChosen)}
          />
        ))}
      {tab === 'timeline' && <StatsTimeline username={username} types={filters.types} period={period} range={range} />}
      {tab === 'insights' && <InsightsSection />}
      {tab === 'list' && <ImmersionListStats username={username} />}
    </div>
  );
}
