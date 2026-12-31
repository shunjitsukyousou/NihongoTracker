import { useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { BookCheck, ListFilter } from 'lucide-react';
import { useOutletContext } from 'react-router-dom';
import { getUserStatsFn, getUserTagsByUsernameFn } from '../api/trackerApi';
import ImmersionListStats from '../components/ImmersionListStats';
import InsightsSection from '../components/insights/InsightsSection';
import PeriodPicker from '../components/PeriodPicker';
import ReleaseYears from '../components/stats/ReleaseYears';
import StatsFilters from '../components/stats/StatsFilters';
import StatsGenres from '../components/stats/StatsGenres';
import StatsLanguages from '../components/stats/StatsLanguages';
import StatsMakers from '../components/stats/StatsMakers';
import StatsOverview from '../components/stats/StatsOverview';
import StatsReading from '../components/stats/StatsReading';
import StatsTabs from '../components/stats/StatsTabs';
import StatsTimeline from '../components/stats/StatsTimeline';
import YearRace from '../components/stats/YearRace';
import YearTable from '../components/stats/YearTable';
import StatsLanguageSwitcher from '../components/StatsLanguageSwitcher';
import ChooseTitles from '../components/title/ChooseTitles';
import ChosenTitles from '../components/title/ChosenTitles';
import Button from '../components/ui/Button';
import QueryError from '../components/ui/QueryError';
import { PageLoader } from '../components/ui/Spinner';
import { PictureDetails } from '../contexts/pictureDetails';
import { usePeriod } from '../hooks/usePeriod';
import { useLanguageColor } from '../hooks/useLanguageColor';
import { useImmersionLanguages } from '../hooks/useLogLanguage';
import { useOwnTitles } from '../hooks/useOwnTitles';
import { useShownLanguage } from '../hooks/useShownLanguage';
import { useTimezone } from '../hooks/useTimezone';
import { useAddressFilters } from '../stem/useAddressFilters';
import { useStatsLanguage } from '../store/statsLanguage';
import type { OutletProfileContextType } from '../types';
import { previousRange, rangeText, type DayRange } from '../utils/period';
import { chosenTypesText } from '../utils/logTypes';
import { getMediaDisplayTitle } from '../utils/mediaTitle';
import { countFilters, NO_FILTERS } from '../utils/statsFilters';
import { loggedDays, STATS_TYPES, type TypeStats } from '../utils/statsReport';
import { PREVIOUS_NAMES } from '../utils/statsText';
import { readTitleKeys } from '../utils/titleKeys';

const TABS = [
  { id: 'overview', label: 'Overview' },
  { id: 'reading', label: 'Reading' },
  { id: 'genres', label: 'Genres' },
  { id: 'makers', label: 'Makers' },
  { id: 'timeline', label: 'Timeline' },
  { id: 'languages', label: 'Languages' },
  { id: 'years', label: 'Years' },
  { id: 'list', label: 'Immersion list', shortLabel: 'List' },
  { id: 'insights', label: 'Insights' },
] as const;

/** The language statistics. With `hasChoices` false, the page around it chooses the language and the period. */
export default function StatsScreen({ hasChoices = true }: { hasChoices?: boolean }) {
  const { username } = useOutletContext<OutletProfileContextType>();
  const { params, set } = useAddressFilters();
  const hasLanguages = useImmersionLanguages().length > 1;
  const tabs = TABS.filter(({ id }) => id !== 'languages' || hasLanguages);
  const tab = tabs.find(({ id }) => id === params.get('tab'))?.id ?? 'overview';
  const [filters, setFilters] = useState(NO_FILTERS);
  const [showsFilters, setShowsFilters] = useState(false);
  const { today, period, range, requested, typed, setPeriod } = usePeriod();
  const { timezone, dayStartHour } = useTimezone();
  const titles = readTitleKeys(params.get('titles'));
  const setTitles = (keys: string[]) => set('titles', keys.join(',') || null);
  const [isChoosing, setIsChoosing] = useState(false);
  const chosenLanguage = useStatsLanguage();
  const shownLanguage = useShownLanguage();
  const { titles: ownTitles } = useOwnTitles(titles.length > 0);
  // The chosen titles say the language already.
  const language = titles.length ? undefined : chosenLanguage;
  /** The years, the list, and the insights have no period and no filters. */
  const hasFilters = !['years', 'list', 'insights'].includes(tab);
  const colorOf = useLanguageColor();
  /** This tab shows all languages beside each other. */
  const hasLanguage = tab !== 'languages';
  const hasReport = tab === 'overview' || tab === 'reading';
  const shares = {
    titles: titles.join(',') || undefined,
    includedTags: filters.includedTags.join(',') || undefined,
    excludedTags: filters.excludedTags.join(',') || undefined,
  };
  const request = {
    type: filters.types.length === STATS_TYPES.length ? undefined : filters.types,
    language,
    timezone,
    dayStartHour,
    ...shares,
  };
  // A period that ends today has no last day, so logs of later today count too.
  const wanted = period === 'custom' ? range : { from: range.from };
  const reportQuery = ({ from, to }: DayRange) => {
    const params = { language, timezone, dayStartHour, start: from, end: to, ...shares };
    return { queryKey: ['user-stats', username, params], queryFn: () => getUserStatsFn(username, params) };
  };
  const { data, error, isFetching, refetch } = useQuery({
    ...reportQuery(wanted),
    enabled: hasReport,
    placeholderData: keepPreviousData,
  });
  const before = previousRange(period, range);
  const { data: previous } = useQuery({
    ...reportQuery(before ?? {}),
    enabled: tab === 'overview' && before !== null,
  });

  const names = titles.flatMap((key) => {
    const title = ownTitles.get(key);
    return title ? [getMediaDisplayTitle(title)] : [];
  });
  const { includedTags, excludedTags } = filters;
  const { data: tags = [] } = useQuery({
    queryKey: ['tags', username],
    queryFn: () => getUserTagsByUsernameFn(username),
    enabled: includedTags.length + excludedTags.length > 0,
  });
  /** The names of the tags with these IDs, after a word such as "With". */
  const tagsText = (word: string, ids: string[]) => {
    const chosen = tags.filter((tag) => ids.includes(tag._id));
    return chosen.length > 0 && `${word} ${chosen.map((tag) => tag.name).join(', ')}`;
  };
  /** What a saved picture of a chart says about this page. */
  const details = [
    !titles.length || !hasFilters
      ? hasLanguage
        ? shownLanguage
        : ''
      : names.length === titles.length && names.length <= 3
        ? names.join(', ')
        : `${titles.length} titles`,
    ...(hasFilters
      ? [
          rangeText(range, today),
          chosenTypesText(filters.types, STATS_TYPES),
          tagsText('With', includedTags),
          tagsText('Without', excludedTags),
        ]
      : []),
  ].filter((text): text is string => Boolean(text));

  const isChosen = ({ type }: { type: string }) => filters.types.includes(type);
  const chosenStats = (stats: TypeStats[]) => STATS_TYPES.flatMap((type) => stats.filter((own) => own.type === type)).filter(isChosen);
  const filterCount = countFilters(filters);
  const shared = data && {
    stats: chosenStats(data.statsByType),
    from: range.from,
    // Titles from long ago end with their last log, not today.
    to: range.to ?? ((titles.length > 0 && period === 'total' && loggedDays(data.statsByType).to) || today),
    dayCount: data.totals.dayCount,
    onlyImmersedDays: filters.onlyImmersedDays,
  };
  return (
    <div className="space-y-5">
      <StatsTabs tabs={tabs} tab={tab} onChange={(id) => set('tab', id === 'overview' ? null : id)} />
      {(hasChoices || hasFilters) && (
        <div className="flex flex-wrap items-center gap-2">
          {hasFilters && hasChoices && <PeriodPicker asButtons period={period} range={typed} onChange={setPeriod} />}
          {hasFilters && (
            <Button size="sm" appearance="outline" aria-expanded={showsFilters} onClick={() => setShowsFilters(!showsFilters)}>
              <ListFilter className="h-4 w-4" aria-hidden="true" />
              Filters{filterCount > 0 && ` (${filterCount})`}
            </Button>
          )}
          {hasFilters && (
            <Button size="sm" appearance="outline" onClick={() => setIsChoosing(true)}>
              <BookCheck className="h-4 w-4" aria-hidden="true" />
              Titles{titles.length > 0 && ` (${titles.length})`}
            </Button>
          )}
          {hasChoices && hasLanguage && (!titles.length || !hasFilters) && <StatsLanguageSwitcher className="sm:ml-auto" />}
        </div>
      )}
      {hasFilters && <ChosenTitles keys={titles} onChange={setTitles} />}
      {isChoosing && (
        <ChooseTitles
          chosen={titles}
          onClose={() => setIsChoosing(false)}
          onSave={(keys) => {
            setTitles(keys);
            setIsChoosing(false);
          }}
        />
      )}
      {hasFilters && showsFilters && (
        <StatsFilters values={filters} onChange={setFilters} username={username} onlyTypes={tab === 'timeline'} hasAverage={hasReport} />
      )}
      <PictureDetails value={details}>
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
              hasStreaks={!titles.length}
              previous={before && previous ? { stats: chosenStats(previous.statsByType), name: PREVIOUS_NAMES[period]! } : undefined}
            />
          ) : (
            <StatsReading
              {...shared}
              color={language && colorOf(language)}
              speeds={(data.readingSpeedData ?? []).filter(isChosen)}
              difficulties={(data.readingSpeedByDifficultyData ?? []).filter(isChosen)}
            />
          ))}
        {tab === 'genres' && (
          <StatsGenres
            username={username}
            request={request}
            period={period}
            range={range}
            before={before}
            today={today}
          />
        )}
        {tab === 'makers' && <StatsMakers username={username} request={{ ...request, start: wanted.from, end: wanted.to }} />}
        {tab === 'timeline' && <StatsTimeline username={username} types={filters.types} titles={shares.titles} language={language} period={period} range={requested} />}
        {tab === 'languages' && (
          <StatsLanguages
            username={username}
            request={{ timezone, dayStartHour, ...shares, start: wanted.from, end: wanted.to }}
            types={filters.types}
            range={range}
            today={today}
          />
        )}
        {tab === 'years' && (
          <>
            <YearRace scope={hasChoices ? 'languages' : 'both'} />
            <YearTable username={username} />
            <ReleaseYears username={username} />
          </>
        )}
        {tab === 'insights' && <InsightsSection />}
        {tab === 'list' && <ImmersionListStats username={username} />}
      </PictureDetails>
    </div>
  );
}
