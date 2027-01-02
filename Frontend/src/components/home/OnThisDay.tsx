import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { getStemLogsFn } from '../../api/stemApi';
import { getUserLogsFn } from '../../api/trackerApi';
import { useLanguageStudy } from '../../hooks/useStudy';
import { useTimezone } from '../../hooks/useTimezone';
import StemLogCard from '../../stem/components/StemLogCard';
import { useStemTopics } from '../../stem/queries';
import { dayMoments } from '../../stem/studyDays';
import type { TopicTree } from '../../stem/topicTree';
import type { StemLog } from '../../stem/types';
import { useStatsLanguage } from '../../store/statsLanguage';
import { useStudyScope } from '../../store/studyScope';
import { useUserDataStore } from '../../store/userData';
import { logLanguage } from '../../utils/immersionLanguages';
import { groupLogs, type LogGroup } from '../../utils/logGroups';
import { mixLogs, type Mixed } from '../../utils/mixLogs';
import { pastYears, yearsAgo } from '../../utils/onThisDay';
import { ActivityDay, ActivitySurface } from '../ActivityDays';
import ActivityLog from '../ActivityLog';
import Button from '../ui/Button';
import QueryError from '../ui/QueryError';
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
        { items: groupLogs(own), dateOf: (group) => group.logs[0].date, hasMore: false },
        { items: stemLogs, dateOf: (log) => log.date, hasMore: false }
      );
      return { day, items };
    })
    .filter(({ items }) => items.length > 0);
  if (!years.length) return null;
  return (
    <HomeSection title="On this day">
      <ActivitySurface>
        {years.map(({ day, items }) => (
          <Year key={day} title={yearsAgo(day, study.today)} year={day.slice(0, 4)} items={items} tree={tree} />
        ))}
      </ActivitySurface>
    </HomeSection>
  );
}

interface YearProps {
  title: string;
  year: string;
  items: Mixed<LogGroup, StemLog>[];
  tree: TopicTree;
}

function Year({ title, year, items, tree }: YearProps) {
  const [showsAll, setShowsAll] = useState(false);
  return (
    <ActivityDay label={title} heading={title} aside={year}>
      {(showsAll ? items : items.slice(0, SHORT)).map((entry) =>
        entry.side === 'first' ? (
          <ActivityLog key={entry.item.key} group={entry.item} />
        ) : (
          <StemLogCard key={entry.item._id} log={entry.item} tree={tree} isRow />
        )
      )}
      {items.length > SHORT && !showsAll && (
        <Button size="sm" appearance="ghost" className="mt-1" onClick={() => setShowsAll(true)}>
          Show {items.length - SHORT} more
        </Button>
      )}
    </ActivityDay>
  );
}
