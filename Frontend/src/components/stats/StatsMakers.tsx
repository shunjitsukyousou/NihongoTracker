import { useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { ChevronDown } from 'lucide-react';
import { getMakersFn, type StatsRequest } from '../../api/trackerApi';
import type { IMaker, IMakerReport } from '../../types';
import { plural } from '../../utils/plural';
import { hoursText } from '../../utils/statsText';
import Button from '../ui/Button';
import QueryError from '../ui/QueryError';
import RowButton from '../ui/RowButton';
import { PageLoader } from '../ui/Spinner';
import { StatsCard } from './StatsParts';
import TitleTimes from './TitleTimes';

const GROUPS = {
  studios: { label: 'Studios', empty: 'No title with a known studio in this period.' },
  writers: { label: 'Writers', empty: 'No title with a known writer in this period.' },
  directors: { label: 'Directors', empty: 'No title with a known director in this period.' },
  voices: { label: 'Voice actors', empty: 'No title with a known voice actor in this period.' },
} satisfies Partial<Record<keyof IMakerReport, { label: string; empty: string }>>;
type Group = keyof typeof GROUPS;

const FIRST_ROWS = 15;

/** The studios and the people with the most time. */
export default function StatsMakers({ username, request }: { username: string; request: StatsRequest }) {
  const [group, setGroup] = useState<Group>('studios');
  const [showsAll, setShowsAll] = useState(false);
  const { data, error, isFetching, refetch } = useQuery({
    queryKey: ['user-makers', username, request],
    queryFn: () => getMakersFn(username, request),
    placeholderData: keepPreviousData,
  });
  if (!data) return error ? <QueryError error={error} onRetry={() => void refetch()} retrying={isFetching} /> : <PageLoader />;
  const makers = data[group];
  const shown = showsAll ? makers : makers.slice(0, FIRST_ROWS);
  return (
    <div className="space-y-5">
      <div className="join flex-wrap" role="group" aria-label="Makers">
        {(Object.keys(GROUPS) as Group[]).map((id) => (
          <button
            key={id}
            type="button"
            aria-pressed={group === id}
            className={group === id ? 'join-item btn btn-primary btn-sm' : 'join-item btn btn-outline btn-sm'}
            onClick={() => {
              setGroup(id);
              setShowsAll(false);
            }}
          >
            {GROUPS[id].label}
          </button>
        ))}
      </div>
      <StatsCard isChart title={GROUPS[group].label}>
        {makers.length ? (
          <ol className="-mx-2 space-y-1">
            {shown.map((maker, index) => (
              <MakerRow key={`${group}:${maker.name}:${maker.original ?? ''}`} maker={maker} place={index + 1} />
            ))}
          </ol>
        ) : (
          <p className="py-8 text-center text-base-content/70">{GROUPS[group].empty}</p>
        )}
        {makers.length > shown.length && (
          <Button size="sm" appearance="outline" onClick={() => setShowsAll(true)}>
            Show {makers.length - shown.length} more
          </Button>
        )}
        <div className="space-y-1 text-sm text-base-content/70">
          {makers.length > 0 && <p>A title counts in full for each of its makers.</p>}
          {data.waiting > 0 && (
            <p>
              The makers of {data.waiting} {plural(data.waiting, 'title', 'titles')} are still missing. The app reads them from VNDB and AniList in
              the background.
            </p>
          )}
        </div>
      </StatsCard>
    </div>
  );
}

function MakerRow({ maker, place }: { maker: IMaker; place: number }) {
  const [isOpen, setIsOpen] = useState(false);
  return (
    <li>
      <RowButton className="px-2 py-2" aria-expanded={isOpen} onClick={() => setIsOpen(!isOpen)}>
        <span className="w-6 shrink-0 text-right text-sm text-base-content/70 tabular-nums">{place}</span>
        <span className="min-w-0 flex-1">
          <span className="block font-medium break-words">{maker.original ?? maker.name}</span>
          {maker.original && <span className="block text-sm break-words text-base-content/70">{maker.name}</span>}
        </span>
        <span className="shrink-0 text-right text-sm">
          <span className="block font-medium">{hoursText(maker.minutes)}</span>
          <span className="block text-base-content/70">
            {maker.titleCount} {plural(maker.titleCount, 'title', 'titles')}
          </span>
        </span>
        <ChevronDown className={isOpen ? 'h-4 w-4 shrink-0 rotate-180' : 'h-4 w-4 shrink-0'} aria-hidden="true" />
      </RowButton>
      {isOpen && (
        <div className="space-y-3 py-3 pr-2 pl-11">
          <TitleTimes titles={maker.titles} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3" />
          {maker.titleCount > maker.titles.length && (
            <p className="text-sm text-base-content/70">The {maker.titles.length} titles with the most time.</p>
          )}
        </div>
      )}
    </li>
  );
}
