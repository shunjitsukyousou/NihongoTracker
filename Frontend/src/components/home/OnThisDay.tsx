import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { getStemLogsFn } from '../../api/stemApi';
import { getUserLogsFn } from '../../api/trackerApi';
import { useLanguageStudy } from '../../hooks/useStudy';
import { useTimezone } from '../../hooks/useTimezone';
import { useStemTopics } from '../../stem/queries';
import { dayMoments } from '../../stem/studyDays';
import type { StemLog } from '../../stem/types';
import { useStatsLanguage } from '../../store/statsLanguage';
import { useStudyScope } from '../../store/studyScope';
import { useUserDataStore } from '../../store/userData';
import type { ILog } from '../../types';
import { logLanguage } from '../../utils/immersionLanguages';
import { mixLogs, type Mixed } from '../../utils/mixLogs';
import { pastYears, yearsAgo } from '../../utils/onThisDay';
import Button from '../ui/Button';
import QueryError from '../ui/QueryError';
import { LogRow, StemRow } from './ActivityList';
import HomeSection from './HomeSection';

/** The logs of a year that show before the user asks for all. */
const SHORT = 3;

/** The logs of this day in the years before. Nothing shows without one. */
export default function OnThisDay() {
  const username = useUserDataStore((state) => state.user?.username);
  const scope = useStudyScope();
  const language = useStatsLanguage();
  const { timezone, dayStartHour } = useTimezone();
  const { data: study } = useLanguageStudy();
  const [hasLanguages, hasStem] = [scope !== 'stem', scope !== 'languages'];
  const { tree } = useStemTopics(hasStem);
  const days = study ? pastYears(study.days, study.today, scope) : [];

  const past = useQuery({
    // A change of ['study'] also loads these logs again.
    queryKey: ['study', 'onThisDay', username, days, scope, timezone, dayStartHour],
    queryFn: () =>
      Promise.all(
        days.map(async (day) => {
          const [logs, stem] = await Promise.all([
            hasLanguages ? getUserLogsFn(username!, { start: day, end: day, limit: 0 }) : [],
            hasStem ? getStemLogsFn({ ...dayMoments(day, { timezone, dayStartHour }), limit: 100 }) : null,
          ]);
          return { day, logs, stemLogs: stem?.logs ?? [] };
        })
      ),
    enabled: Boolean(username) && days.length > 0,
  });
  if (!study || !days.length) return null;
  if (past.isError && !past.data)
    return (
      <HomeSection title="On this day">
        <QueryError error={past.error} onRetry={() => void past.refetch()} retrying={past.isFetching} />
      </HomeSection>
    );

  // A day of STEM can have only reviews, which have no log.
  const years = (past.data ?? [])
    .map(({ day, logs, stemLogs }) => {
      const own = logs.filter((log) => !log.unknownDate && (!language || logLanguage(log) === language));
      const { items } = mixLogs(
        { items: own, dateOf: (log) => log.date, hasMore: false },
        { items: stemLogs, dateOf: (log) => log.date, hasMore: false }
      );
      return { day, items };
    })
    .filter(({ items }) => items.length > 0);
  if (!years.length) return null;
  return (
    <HomeSection title="On this day">
      <div className="surface px-4 pb-2 sm:px-5">
        {years.map(({ day, items }) => (
          <Year key={day} title={yearsAgo(day, study.today)} year={day.slice(0, 4)} items={items} tree={tree} />
        ))}
      </div>
    </HomeSection>
  );
}

interface YearProps {
  title: string;
  year: string;
  items: Mixed<ILog, StemLog>[];
  tree: Parameters<typeof StemRow>[0]['tree'];
}

function Year({ title, year, items, tree }: YearProps) {
  const [showsAll, setShowsAll] = useState(false);
  return (
    <section>
      <h3 className="flex justify-between gap-3 pt-4 pb-2 text-sm font-semibold text-base-content/70 tabular-nums">
        <span>{title}</span>
        <span>{year}</span>
      </h3>
      <ul className="divide-y divide-base-300 border-t border-base-300">
        {(showsAll ? items : items.slice(0, SHORT)).map((entry) => (
          <li key={`${entry.side}:${entry.item._id}`}>
            {entry.side === 'first' ? <LogRow log={entry.item} /> : <StemRow log={entry.item} tree={tree} />}
          </li>
        ))}
      </ul>
      {items.length > SHORT && !showsAll && (
        <Button size="sm" appearance="ghost" className="mb-1" onClick={() => setShowsAll(true)}>
          Show {items.length - SHORT} more
        </Button>
      )}
    </section>
  );
}
