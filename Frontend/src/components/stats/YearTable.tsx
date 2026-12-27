import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { getYearsFn } from '../../api/trackerApi';
import { useStatsLanguage } from '../../store/statsLanguage';
import { useStudyScopeStore } from '../../store/studyScope';
import { useUserDataStore } from '../../store/userData';
import { numberText } from '../../utils/numberText';
import { plural } from '../../utils/plural';
import { hoursText } from '../../utils/statsText';
import { yearNote } from '../../utils/yearRows';
import QueryError from '../ui/QueryError';
import { StatsCard } from './StatsParts';

/** Wrapped has no earlier year. */
const FIRST_WRAPPED = 2000;

interface YearRowsProps {
  /** Which side Wrapped shows after a press on a year. */
  side: 'languages' | 'stem';
  columns: string[];
  /** The newest first. */
  years: { year: number; values: string[] }[];
  /** The numbers of the logs without a date. */
  undated?: string[];
  firstDay: string | null;
  today: string;
}

/** The table of the years that the languages and STEM share. A press on a year opens its Wrapped. */
export function YearRows({ side, columns, years, undated, firstDay, today }: YearRowsProps) {
  const username = useUserDataStore((state) => state.user?.username);
  const { scope, setScope } = useStudyScopeStore();
  const row = (values: string[]) =>
    values.map((value, index) => (
      <td key={columns[index]} className="text-right whitespace-nowrap tabular-nums">
        {value}
      </td>
    ));
  return (
    <StatsCard isChart title="Year by year">
      {years.length || undated ? (
        <div className="overflow-x-auto">
          <table className="table w-auto min-w-full" aria-label="Year by year">
            <thead>
              <tr>
                <th scope="col" className="sticky left-0 z-1 bg-base-100">Year</th>
                {columns.map((name) => (
                  <th key={name} scope="col" className="text-right whitespace-normal">{name}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {years.map(({ year, values }) => (
                <tr key={year}>
                  <th scope="row" className="sticky left-0 z-1 bg-base-100 whitespace-nowrap">
                    {year < FIRST_WRAPPED ? (
                      year
                    ) : (
                      <Link
                        to={`/user/${username}/wrapped?year=${year}`}
                        className="link link-hover"
                        onClick={() => {
                          if (scope !== 'both' && scope !== side) setScope(side);
                        }}
                      >
                        {year}
                      </Link>
                    )}
                    <span className="block text-xs font-normal text-base-content/70">{yearNote(year, firstDay, today)}</span>
                  </th>
                  {row(values)}
                </tr>
              ))}
              {undated && (
                <tr>
                  <th scope="row" className="sticky left-0 z-1 bg-base-100 font-normal whitespace-nowrap">No date</th>
                  {row(undated)}
                </tr>
              )}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="py-12 text-center text-base-content/70">No logs yet.</p>
      )}
    </StatsCard>
  );
}

/** The numbers of the languages in each year. */
export default function YearTable({ username }: { username: string }) {
  const language = useStatsLanguage();
  const { data, error, isFetching, refetch } = useQuery({
    queryKey: ['user-years', username, language],
    queryFn: () => getYearsFn(username, language),
  });
  if (!data)
    return error ? (
      <QueryError error={error} onRetry={() => void refetch()} retrying={isFetching} />
    ) : (
      <div className="skeleton h-64 rounded-box" />
    );
  const values = ({ minutes, chars, finished, speed }: (typeof data.years)[number] | NonNullable<typeof data.undated>, streak: string) => [
    hoursText(minutes),
    numberText(chars),
    numberText(finished),
    speed === null ? '-' : numberText(speed),
    streak,
  ];
  return (
    <YearRows
      side="languages"
      columns={['Time', 'Characters', 'Finished titles', 'Characters per hour', 'Longest streak']}
      years={data.years.map((year) => ({
        year: year.year,
        values: values(year, `${numberText(year.longestStreak)} ${plural(year.longestStreak, 'day', 'days')}`),
      }))}
      undated={data.undated ? values(data.undated, '-') : undefined}
      firstDay={data.firstDay}
      today={data.today}
    />
  );
}
