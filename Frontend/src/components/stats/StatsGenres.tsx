import { useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { getGenresFn } from '../../api/trackerApi';
import { useThemeColors } from '../../hooks/useThemeColors';
import { useUserDataStore } from '../../store/userData';
import { genreDays, genreSeries, MAX_GENRE_LINES } from '../../utils/genreReport';
import { getMediaDisplayTitle, titleLang } from '../../utils/mediaTitle';
import type { DayRange, PeriodName } from '../../utils/period';
import { plural } from '../../utils/plural';
import { changeText, hoursText, PREVIOUS_NAMES } from '../../utils/statsText';
import LineChart from '../LineChart';
import QueryError from '../ui/QueryError';
import { PageLoader } from '../ui/Spinner';
import { Cover } from '../wrapped/TopMedia';
import { RankedBars, StatsCard } from './StatsParts';

interface StatsGenresProps {
  username: string;
  /** The filters of the request, without the days. */
  request: Omit<NonNullable<Parameters<typeof getGenresFn>[1]>, 'start' | 'end'>;
  period: PeriodName;
  range: DayRange;
  /** The same days of the period before. */
  before: Required<DayRange> | null;
  today: string;
}

/** The time of each genre, and how it changes. */
export default function StatsGenres({ username, request, period, range, before, today }: StatsGenresProps) {
  const [chosen, setChosen] = useState<string | null>(null);
  const blurAdult = useUserDataStore((state) => state.user?.settings?.blurAdultContent ?? true);
  const { primary, secondary, accent, warning, info, baseContent } = useThemeColors(1);
  const colors = [primary, secondary, accent, warning, info];
  const query = ({ from, to }: DayRange) => {
    const params = { ...request, start: from, end: to };
    return { queryKey: ['user-genres', username, params], queryFn: () => getGenresFn(username, params) };
  };
  const { data, error, isFetching, refetch } = useQuery({
    ...query(period === 'custom' ? range : { from: range.from }),
    placeholderData: keepPreviousData,
  });
  const { data: previous } = useQuery({ ...query(before ?? {}), enabled: before !== null });
  if (!data) return error ? <QueryError error={error} onRetry={() => void refetch()} retrying={isFetching} /> : <PageLoader />;

  const { genres } = data;
  const colorOf = (index: number) => colors[index] ?? baseContent;
  // A new period can have no time in the chosen genre.
  const shown = genres.find(({ name }) => name === chosen);
  const lines = shown ? [shown] : genres.slice(0, MAX_GENRE_LINES);
  const logged = genreDays(genres);
  const from = range.from ?? logged.from;
  const to = range.to ?? (logged.to && logged.to > today ? logged.to : today);
  const chart = from ? genreSeries(lines, from, to) : null;
  const change = (name: string, minutes: number) => {
    const than = PREVIOUS_NAMES[period];
    if (!before || !previous || !than) return '';
    const old = previous.genres.find((genre) => genre.name === name)?.minutes ?? 0;
    return old ? `, ${changeText(minutes, old, than)}` : `, none ${than}`;
  };
  const first = shown ?? genres[0];
  return (
    <div className="space-y-5">
      <StatsCard title={shown ? `Time in ${shown.name}` : 'Time by genre and date'}>
        {chart && lines.length ? (
          <div role="img" aria-label={`Time of ${lines.map(({ name }) => name).join(', ')}`}>
            <LineChart
              compact
              data={{
                labels: chart.labels,
                datasets: chart.series.map(({ name, minutes }) => {
                  const color = colorOf(genres.findIndex((genre) => genre.name === name));
                  return {
                    label: `${name} (hours)`,
                    data: minutes.map((value) => Math.round(value / 6) / 10),
                    borderColor: color,
                    backgroundColor: color,
                  };
                }),
              }}
            />
          </div>
        ) : (
          <p className="py-12 text-center text-base-content/70">No title with a genre in this period.</p>
        )}
      </StatsCard>
      <div className="grid min-w-0 items-start gap-5 lg:grid-cols-3">
        <StatsCard title="Time by genre" className="lg:col-span-2">
          <RankedBars
            rows={genres.map(({ name, minutes }, index) => ({
              id: name,
              label: name,
              value: minutes,
              text: `${hoursText(minutes)}${change(name, minutes)}`,
              color: colorOf(index),
            }))}
            chosen={shown?.name ?? null}
            onChange={setChosen}
          />
          <div className="space-y-1 text-sm text-base-content/70">
            {genres.length > 0 && <p>A title counts in full for each of its genres.</p>}
            {data.minutesWithout > 0 && <p>{hoursText(data.minutesWithout)} have no genre, such as books, videos, and audio.</p>}
            {data.waiting > 0 && (
              <p>
                {data.waiting} {plural(data.waiting, 'visual novel', 'visual novels')} without genres yet. The app reads them from VNDB in the
                background.
              </p>
            )}
          </div>
        </StatsCard>
        {first && (
          <StatsCard title={`Most time in ${first.name}`}>
            <ul className="space-y-3">
              {first.top.map((title) => (
                <li key={`${title.type}:${title.mediaId}`} className="flex items-center gap-3">
                  <Cover media={title} blurAdult={blurAdult} className="w-12" />
                  <div className="min-w-0">
                    <p className="line-clamp-2 text-sm font-medium break-words" lang={titleLang(title)}>
                      {getMediaDisplayTitle(title, title.mediaId)}
                    </p>
                    <p className="text-sm text-base-content/70">{hoursText(title.time)}</p>
                  </div>
                </li>
              ))}
            </ul>
            {first.titleCount > first.top.length && (
              <p className="text-sm text-base-content/70">
                {first.titleCount} titles in this genre.
              </p>
            )}
          </StatsCard>
        )}
      </div>
    </div>
  );
}
