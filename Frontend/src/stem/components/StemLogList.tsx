import type { StemLogFilter } from '../../api/stemApi';
import InfiniteScrollSentinel from '../../components/ui/InfiniteScrollSentinel';
import QueryError from '../../components/ui/QueryError';
import { SkeletonCard } from '../../components/ui/Skeleton';
import { isMobileApp } from '../../utils/nativeRuntime';
import { plural } from '../../utils/plural';
import { useStemLogPages, useStemTopics } from '../queries';
import { useStemSelection } from '../useStemSelection';
import SelectableStemLog from './SelectableStemLog';
import StemLogCard from './StemLogCard';
import StemSelectionBar from './StemSelectionBar';

/** The logs of a filter, newest first. It loads more at the end of the page. */
export default function StemLogList({
  filter = {},
  emptyText = 'No logs yet',
  selectable = false,
}: {
  filter?: StemLogFilter;
  emptyText?: string;
  selectable?: boolean;
}) {
  const { tree } = useStemTopics();
  const { query, logs } = useStemLogPages(filter);
  const total = query.data?.pages[query.data.pages.length - 1].total ?? 0;

  const selection = useStemSelection(logs, JSON.stringify(filter));

  if (!query.data)
    return query.isError ? (
      <QueryError
        error={query.error}
        onRetry={() => void query.refetch()}
        retrying={query.isFetching}
      />
    ) : (
      <div className="space-y-3">
        <SkeletonCard />
        <SkeletonCard />
      </div>
    );
  if (!logs.length)
    return <p className="surface px-4 py-12 text-center text-base-content/70">{emptyText}</p>;

  const { chosen } = selection;
  return (
    <div className="space-y-3">
      {selectable && (
        <p className="text-sm text-base-content/70">
          {total} {plural(total, 'log', 'logs')}
          {isMobileApp() && !chosen.length && '. Hold a log to select it.'}
        </p>
      )}
      {chosen.length > 0 && <StemSelectionBar selection={selection} />}
      <ul className="space-y-3">
        {logs.map((log) => (
          <li key={log._id}>
            {selectable ? (
              <SelectableStemLog log={log} tree={tree} selection={selection} />
            ) : (
              <StemLogCard log={log} tree={tree} />
            )}
          </li>
        ))}
      </ul>
      <InfiniteScrollSentinel
        hasNextPage={query.hasNextPage}
        isFetchingNextPage={query.isFetchingNextPage}
        onLoadMore={() => void query.fetchNextPage()}
      />
    </div>
  );
}
