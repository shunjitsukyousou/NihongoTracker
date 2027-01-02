import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { getStemLogsFn } from '../../api/stemApi';
import { getUserLogsFn } from '../../api/trackerApi';
import StemLogCard from '../../stem/components/StemLogCard';
import { useStemTopics } from '../../stem/queries';
import { stemKeys } from '../../stem/queryKeys';
import { useStudyScope } from '../../store/studyScope';
import { useUserDataStore } from '../../store/userData';
import { groupLogs, type LogGroup } from '../../utils/logGroups';
import { mixLogs } from '../../utils/mixLogs';
import ActivityDays, { ActivitySurface, type ActivityEntry } from '../ActivityDays';
import ActivityLog from '../ActivityLog';
import QueryError from '../ui/QueryError';
import HomeSection from './HomeSection';

const LIMIT = 10;

/** The list has only logs with a date. */
const dateOfGroup = ({ logs }: LogGroup) => logs[0].date!;

/** The newest logs by day, in the same form as on the profile. */
export default function ActivityList() {
  const username = useUserDataStore((state) => state.user?.username);
  const scope = useStudyScope();
  const [hasLanguages, hasStem] = [scope !== 'stem', scope !== 'languages'];
  const { tree } = useStemTopics(hasStem);
  const languages = useQuery({
    queryKey: ['logs', username, 'newest'],
    queryFn: () => getUserLogsFn(username!, { limit: LIMIT, onlyDated: true }),
    // Logs can arrive from the other computers through the sync, so read again after a minute.
    staleTime: 60_000,
    enabled: hasLanguages && Boolean(username),
  });
  const stem = useQuery({
    queryKey: stemKeys.logs({ limit: LIMIT }),
    queryFn: () => getStemLogsFn({ limit: LIMIT }),
    enabled: hasStem,
  });
  const used = [...(hasLanguages ? [languages] : []), ...(hasStem ? [stem] : [])];
  const failed = used.find((query) => query.isError && !query.data);

  const content = () => {
    if (failed) return <QueryError error={failed.error} onRetry={() => void failed.refetch()} retrying={failed.isFetching} />;
    if (used.some((query) => !query.data)) return <div className="skeleton h-96 rounded-box" />;
    const { items } = mixLogs(
      { items: hasLanguages ? groupLogs(languages.data ?? []) : [], dateOf: dateOfGroup, hasMore: false },
      { items: hasStem ? (stem.data?.logs ?? []) : [], dateOf: (log) => log.date, hasMore: false }
    );
    if (!items.length) return <p className="surface px-4 py-8 text-center text-base-content/70">Nothing logged yet</p>;
    const entries = items.slice(0, LIMIT).map((entry): ActivityEntry =>
      entry.side === 'first'
        ? { key: entry.item.key, date: dateOfGroup(entry.item), node: <ActivityLog group={entry.item} /> }
        : { key: entry.item._id, date: entry.item.date, node: <StemLogCard log={entry.item} tree={tree} isRow /> }
    );
    return (
      <ActivitySurface>
        <ActivityDays entries={entries} scope={scope} />
      </ActivitySurface>
    );
  };

  return (
    <HomeSection
      title="Activity"
      action={
        <Link to={scope === 'stem' ? '/stem/logs' : `/user/${username}`} className="link-hover text-sm text-base-content/70">
          See all
        </Link>
      }
    >
      {content()}
    </HomeSection>
  );
}
