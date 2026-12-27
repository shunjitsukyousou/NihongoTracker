import { useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { ListFilter } from 'lucide-react';
import { getStemStatsFn } from '../../api/stemApi';
import PeriodPicker from '../../components/PeriodPicker';
import StatsTabs from '../../components/stats/StatsTabs';
import YearRace from '../../components/stats/YearRace';
import Button from '../../components/ui/Button';
import DropdownSelect from '../../components/ui/DropdownSelect';
import QueryError from '../../components/ui/QueryError';
import { PageLoader } from '../../components/ui/Spinner';
import { PictureDetails } from '../../contexts/pictureDetails';
import { usePeriod } from '../../hooks/usePeriod';
import { previousRange, rangeText } from '../../utils/period';
import { PREVIOUS_NAMES } from '../../utils/statsText';
import { KIND_LABELS } from '../labels';
import { stemKeys } from '../queryKeys';
import { useStemResources, useStemTopics } from '../queries';
import { RESOURCE_KINDS } from '../types';
import { useAddressFilters } from '../useAddressFilters';
import StemInsights from './StemInsights';
import StemStatsExercises from './StemStatsExercises';
import StemStatsOverview from './StemStatsOverview';
import StemStatsTopics from './StemStatsTopics';
import StemYearTable from './StemYearTable';
import TopicFilter from './TopicFilter';

const TABS = [
  { id: 'overview', label: 'Overview' },
  { id: 'exercises', label: 'Exercises' },
  { id: 'topics', label: 'Topics and resources', shortLabel: 'Topics' },
  { id: 'years', label: 'Years' },
  { id: 'insights', label: 'Insights' },
] as const;
const FILTERS = ['topic', 'resource', 'kind'];

/** The STEM statistics. The address has the open tab and the filters, as for the languages. */
export default function StemStats({ hasPeriod = true }: { hasPeriod?: boolean }) {
  const { params, set } = useAddressFilters();
  const tab = TABS.find(({ id }) => id === params.get('tab'))?.id ?? 'overview';
  return (
    <div className="space-y-5">
      <StatsTabs tabs={TABS} tab={tab} onChange={(id) => set('tab', id === 'overview' ? null : id)} />
      {tab === 'insights' ? (
        <PictureDetails value={['STEM']}>
          <StemInsights />
        </PictureDetails>
      ) : tab === 'years' ? (
        <PictureDetails value={['STEM']}>
          <YearRace scope={hasPeriod ? 'stem' : 'both'} />
          <StemYearTable />
        </PictureDetails>
      ) : (
        <Report tab={tab} hasPeriod={hasPeriod} />
      )}
    </div>
  );
}

/** The tabs that show the numbers of a period. */
function Report({ tab, hasPeriod }: { tab: 'overview' | 'exercises' | 'topics'; hasPeriod: boolean }) {
  const { today, period, range, requested, typed, setPeriod } = usePeriod();
  const { params, set, clear } = useAddressFilters();
  const [showsFilters, setShowsFilters] = useState(false);
  const { data: resources = [] } = useStemResources();
  const { tree } = useStemTopics();
  const [topic, resource, kind] = FILTERS.map((name) => params.get(name) ?? undefined);
  const count = [topic, resource, kind].filter(Boolean).length;
  const filter = { ...requested, topic, resource, kind };
  const { data, error, isFetching, refetch } = useQuery({
    queryKey: stemKeys.stats(filter),
    queryFn: () => getStemStatsFn(filter),
    placeholderData: keepPreviousData,
  });
  const before = previousRange(period, range);
  const filterBefore = { ...filter, ...before };
  const { data: previous } = useQuery({
    queryKey: stemKeys.stats(filterBefore),
    queryFn: () => getStemStatsFn(filterBefore),
    enabled: tab === 'overview' && before !== null,
  });
  const details = [
    'STEM',
    rangeText(range, today),
    topic && tree.get(topic)?.name,
    resource && resources.find(({ _id: id }) => id === resource)?.title,
    kind && KIND_LABELS[kind as keyof typeof KIND_LABELS],
  ].filter((text): text is string => Boolean(text));
  const width = 'max-w-56';
  const lastDay = data?.days[data.days.length - 1]?.day;
  const to = range.to ?? today;
  // A log can have a day to come.
  const days = { from: range.from ?? data?.days[0]?.day ?? today, to: lastDay && lastDay > to ? lastDay : to };
  return (
    <PictureDetails value={details}>
      <div className="flex flex-wrap items-center gap-2">
        {hasPeriod && <PeriodPicker asButtons period={period} range={typed} onChange={setPeriod} />}
        <Button size="sm" appearance="outline" aria-expanded={showsFilters} onClick={() => setShowsFilters(!showsFilters)}>
          <ListFilter className="h-4 w-4" aria-hidden="true" />
          Filters{count > 0 && ` (${count})`}
        </Button>
      </div>
      {showsFilters && (
        <section className="surface flex flex-wrap items-center gap-2 p-4" aria-label="Filters">
          <TopicFilter topic={topic ?? null} tree={tree} onChange={(id) => set('topic', id)} />
          <DropdownSelect
            aria-label="Resource"
            className={width}
            value={resource ?? ''}
            onChange={(event) => set('resource', event.target.value || null)}
          >
            <option value="">All resources</option>
            {resources.map(({ _id: id, title }) => (
              <option key={id} value={id}>
                {title}
              </option>
            ))}
          </DropdownSelect>
          <DropdownSelect
            aria-label="Kind of resource"
            className={width}
            value={kind ?? ''}
            onChange={(event) => set('kind', event.target.value || null)}
          >
            <option value="">All kinds</option>
            {RESOURCE_KINDS.map((name) => (
              <option key={name} value={name}>
                {KIND_LABELS[name]}
              </option>
            ))}
          </DropdownSelect>
          {count > 0 && (
            <Button size="sm" appearance="ghost" onClick={() => clear(FILTERS)}>
              Clear filters
            </Button>
          )}
        </section>
      )}
      {!data ? (
        error ? (
          <QueryError error={error} onRetry={() => void refetch()} retrying={isFetching} />
        ) : (
          <PageLoader />
        )
      ) : tab === 'overview' ? (
        <StemStatsOverview
          {...days}
          stats={data}
          previous={before && previous ? { totals: previous.totals, name: PREVIOUS_NAMES[period]! } : undefined}
          tree={tree}
          topic={topic ?? null}
          onTopic={(id) => set('topic', id)}
        />
      ) : tab === 'exercises' ? (
        <StemStatsExercises {...days} stats={data} filter={filter} />
      ) : (
        <StemStatsTopics stats={data} tree={tree} />
      )}
    </PictureDetails>
  );
}
