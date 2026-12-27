import { useQueries } from '@tanstack/react-query';
import { getUserStatsFn, type StatsRequest } from '../../api/trackerApi';
import { useLevels } from '../../hooks/useLevels';
import { useImmersionLanguages } from '../../hooks/useLogLanguage';
import { useThemeColors } from '../../hooks/useThemeColors';
import { languageName } from '../../utils/immersionLanguages';
import { numberText } from '../../utils/numberText';
import { chartBuckets, type DayRange } from '../../utils/period';
import { loggedDays, metricTotal, readingSpeed, sumByKey, type TypeStats } from '../../utils/statsReport';
import { hoursText } from '../../utils/statsText';
import { NumbersRow } from '../title/NumbersTable';
import QueryError from '../ui/QueryError';
import { PageLoader } from '../ui/Spinner';
import { StackedChart, StatsCard } from './StatsParts';

interface StatsLanguagesProps {
  username: string;
  /** The filters of the request, without the types and the language. */
  request: Omit<StatsRequest, 'type' | 'language'>;
  types: string[];
  range: DayRange;
  today: string;
}

/** The numbers of each language beside each other. */
export default function StatsLanguages({ username, request, types, range, today }: StatsLanguagesProps) {
  const languages = useImmersionLanguages();
  const { primary, secondary, accent, warning, info, baseContent } = useThemeColors(1);
  const colors = [primary, secondary, accent, warning, info];
  const { data: levels } = useLevels();
  const reports = useQueries({
    queries: languages.map((language) => {
      const params = { ...request, language };
      return { queryKey: ['user-stats', username, params], queryFn: () => getUserStatsFn(username, params) };
    }),
  });
  const failed = reports.find(({ isError }) => isError);
  if (failed)
    return (
      <QueryError
        error={failed.error}
        onRetry={() => reports.forEach(({ isError, refetch }) => void (isError && refetch()))}
        retrying={reports.some(({ isFetching }) => isFetching)}
      />
    );
  if (reports.some(({ data }) => !data)) return <PageLoader />;

  const isChosen = ({ type }: { type: string }) => types.includes(type);
  const rows = reports.map(({ data }, index) => {
    const stats: TypeStats[] = data!.statsByType.filter(isChosen);
    return {
      id: languages[index],
      name: languageName(languages[index]),
      color: colors[index] ?? baseContent,
      stats,
      minutes: metricTotal(stats, 'time'),
      chars: metricTotal(stats, 'chars'),
      speed: readingSpeed((data!.readingSpeedData ?? []).filter(isChosen)),
      levels: levels?.languages.byLanguage[languages[index]],
    };
  });
  const all = rows.reduce((sum, { minutes }) => sum + minutes, 0);
  const logged = loggedDays(rows.flatMap(({ stats }) => stats));
  const from = range.from ?? logged.from;
  const end = range.to ?? today;
  const table = (label: string, numbers: { name: string; of: (row: (typeof rows)[number]) => string }[]) => (
    <div className="overflow-x-auto">
      <table className="table w-auto min-w-full" aria-label={label}>
        <thead>
          <tr>
            <td className="sticky left-0 z-1 bg-base-100" />
            {rows.map(({ id, name, color }) => (
              <th key={id} scope="col" className="text-base-content">
                <span className="mr-2 inline-block h-2.5 w-2.5 rounded-full" style={{ backgroundColor: color }} aria-hidden="true" />
                {name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {numbers.map(({ name, of }) => (
            <NumbersRow key={name} name={name} values={rows.map((row) => ({ id: row.id, value: of(row) }))} />
          ))}
        </tbody>
      </table>
    </div>
  );
  return (
    <div className="space-y-5">
      <StatsCard title="Time by language and date">
        {from && all > 0 ? (
          <LanguageChart rows={rows} from={from} to={logged.to && logged.to > end ? logged.to : end} />
        ) : (
          <p className="py-12 text-center text-base-content/70">Nothing to show in this period.</p>
        )}
      </StatsCard>
      <div className="grid min-w-0 items-start gap-5 lg:grid-cols-2">
        <StatsCard title="In this period">
          {table('Numbers of the languages', [
            { name: 'Time', of: ({ minutes }) => hoursText(minutes) },
            { name: 'Part of the time', of: ({ minutes }) => (all ? `${Math.round((minutes / all) * 100)}%` : '-') },
            { name: 'Characters', of: ({ chars }) => numberText(chars) },
            { name: 'Characters per hour', of: ({ speed }) => (speed === null ? '-' : numberText(speed)) },
          ])}
          <p className="text-sm text-base-content/70">
            Languages need more or fewer characters to say the same thing, so a higher number does not mean faster reading.
          </p>
        </StatsCard>
        <StatsCard title="Levels now">
          {table('Levels of the languages', [
            { name: 'Level', of: ({ levels: own }) => String(own?.level ?? '-') },
            { name: 'Reading', of: ({ levels: own }) => String(own?.reading.level ?? '-') },
            { name: 'Listening', of: ({ levels: own }) => String(own?.listening.level ?? '-') },
            { name: 'XP', of: ({ levels: own }) => numberText(own?.xp ?? 0) },
          ])}
        </StatsCard>
      </div>
    </div>
  );
}

interface LanguageChartProps {
  rows: { name: string; color: string; stats: TypeStats[] }[];
  from: string;
  to: string;
}

function LanguageChart({ rows, from, to }: LanguageChartProps) {
  const { buckets, keyOf } = chartBuckets(from, to);
  const series = rows.map(({ name, color, stats }) => {
    const sums = stats.map((type) => sumByKey(type, 'time', keyOf));
    return { label: name, color, data: buckets.map(({ key }) => sums.reduce((all, sum) => all + (sum.get(key) ?? 0), 0)) };
  });
  return (
    <StackedChart
      label={`Time in ${rows.map(({ name }) => name).join(' and ')} by date`}
      labels={buckets.map(({ label }) => label)}
      series={series}
      valueText={hoursText}
      isTime
    />
  );
}
