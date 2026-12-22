import { useState, type Dispatch, type SetStateAction } from 'react';
import { keepPreviousData, useInfiniteQuery } from '@tanstack/react-query';
import { CalendarDays, FolderPlus, Trash2 } from 'lucide-react';
import { toast } from 'react-toastify';
import {
  deleteStemLogsFn,
  getStemLogsFn,
  updateStemLogsFn,
  type StemLogFilter,
} from '../../api/stemApi';
import { SelectableLogRow } from '../../components/BulkLogEdit';
import Button from '../../components/ui/Button';
import DatePickerInput from '../../components/ui/DatePickerInput';
import Field from '../../components/ui/Field';
import InfiniteScrollSentinel from '../../components/ui/InfiniteScrollSentinel';
import Modal from '../../components/ui/Modal';
import QueryError from '../../components/ui/QueryError';
import { SkeletonCard } from '../../components/ui/Skeleton';
import { useTimezone } from '../../hooks/useTimezone';
import { getApiErrorMessage } from '../../utils/apiError';
import { confirmDialog } from '../../utils/confirmDialog';
import { parseDateValue } from '../../utils/dateInput';
import { isMobileApp } from '../../utils/nativeRuntime';
import { plural } from '../../utils/plural';
import { getDayKeyInTimezone, pickedDayToUtc } from '../../utils/timezone';
import { stemKeys } from '../queryKeys';
import { useStemChange, useStemTopics } from '../queries';
import type { LogsChange, StemLog } from '../types';
import { deleteLogsText } from '../logText';
import StemLogCard from './StemLogCard';
import TopicSelectModal from './TopicSelectModal';

const PAGE = 20;
const NONE: ReadonlySet<string> = new Set();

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
  const query = useInfiniteQuery({
    queryKey: stemKeys.logPages(filter),
    queryFn: ({ pageParam }) => getStemLogsFn({ ...filter, page: pageParam, limit: PAGE }),
    initialPageParam: 1,
    getNextPageParam: (page, pages) =>
      pages.length * PAGE < page.total ? pages.length + 1 : undefined,
    placeholderData: keepPreviousData,
  });
  // A new log between two requests moves the others, so one log can be in two pages.
  const logs = [
    ...new Map(
      (query.data?.pages ?? []).flatMap((page) => page.logs).map((log) => [log._id, log]),
    ).values(),
  ];
  const total = query.data?.pages[query.data.pages.length - 1].total ?? 0;

  // Another filter starts with an empty selection.
  const scope = JSON.stringify(filter);
  const [selection, setSelection] = useState({ scope, ids: NONE });
  const selected = selection.scope === scope ? selection.ids : NONE;
  const setSelected: Dispatch<SetStateAction<Set<string>>> = (update) =>
    setSelection((current) => {
      const old = new Set(current.scope === scope ? current.ids : NONE);
      return { scope, ids: typeof update === 'function' ? update(old) : update };
    });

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

  const chosen = logs.filter((log) => selected.has(log._id));
  return (
    <div className="space-y-3">
      {selectable && (
        <p className="text-sm text-base-content/70">
          {total} {plural(total, 'log', 'logs')}
          {isMobileApp() && !chosen.length && '. Hold a log to select it.'}
        </p>
      )}
      {chosen.length > 0 && (
        <SelectionBar
          logs={chosen}
          onSelectShown={() => setSelected(new Set(logs.map((log) => log._id)))}
          onClear={() => setSelected(new Set())}
        />
      )}
      <ul className="space-y-3">
        {logs.map((log) => (
          <li key={log._id}>
            {selectable ? (
              <SelectableLogRow
                ids={[log._id]}
                selectedIds={new Set(selected)}
                setSelectedIds={setSelected}
              >
                <StemLogCard log={log} tree={tree} />
              </SelectableLogRow>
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

/** The changes for all selected logs. */
function SelectionBar({
  logs,
  onSelectShown,
  onClear,
}: {
  logs: StemLog[];
  onSelectShown: () => void;
  onClear: () => void;
}) {
  const { timezone } = useTimezone();
  const [dialog, setDialog] = useState<'date' | 'topics' | null>(null);
  const [date, setDate] = useState(() => getDayKeyInTimezone(new Date(), timezone));
  const [dateError, setDateError] = useState<string>();
  const ids = logs.map((log) => log._id);
  const countText = `${logs.length} ${plural(logs.length, 'log', 'logs')}`;

  const update = useStemChange((updates: LogsChange) => updateStemLogsFn(ids, updates), {
    showsError: true,
    onSuccess: ({ updatedCount }) => {
      toast.success(`Updated ${updatedCount} ${plural(updatedCount, 'log', 'logs')}`);
      setDialog(null);
      onClear();
    },
  });
  const remove = useStemChange(() => deleteStemLogsFn(ids), { onSuccess: onClear });
  const open = (kind: 'date' | 'topics') => {
    update.reset();
    setDateError(undefined);
    setDialog(kind);
  };
  const askDelete = async () => {
    if (
      await confirmDialog(deleteLogsText(logs), {
        title: `Delete ${countText}?`,
        destructive: true,
      })
    )
      remove.mutate(undefined);
  };
  const saveDate = () => {
    const day = /^\d{4}-\d{2}-\d{2}$/.test(date) ? parseDateValue(date) : undefined;
    if (day) update.mutate({ date: pickedDayToUtc(day, timezone).toISOString() });
    else setDateError('Enter a date such as 2026-12-31.');
  };
  const error = update.error ? getApiErrorMessage(update.error) : undefined;

  return (
    <div
      role="toolbar"
      aria-label="Selected logs"
      className="surface-raised follow-site-header sticky top-[calc(var(--site-header-offset)+0.5rem)] z-20 flex flex-wrap items-center gap-2 p-3"
    >
      <span className="mr-auto px-1 text-sm font-medium">{countText} selected</span>
      <Button size="sm" onClick={() => open('date')}>
        <CalendarDays className="h-4 w-4" />
        Change date
      </Button>
      <Button size="sm" onClick={() => open('topics')}>
        <FolderPlus className="h-4 w-4" />
        Add topics
      </Button>
      <Button
        size="sm"
        variant="error"
        appearance="outline"
        loading={remove.isPending}
        onClick={() => void askDelete()}
      >
        <Trash2 className="h-4 w-4" />
        Delete
      </Button>
      <Button size="sm" appearance="ghost" onClick={onSelectShown}>
        Select shown
      </Button>
      <Button size="sm" appearance="ghost" onClick={onClear}>
        Clear
      </Button>
      {dialog === 'date' && (
        <Modal
          open
          onClose={() => setDialog(null)}
          title={`Change the date of ${countText}`}
          size="sm"
          actions={
            <>
              <Button appearance="ghost" onClick={() => setDialog(null)}>
                Cancel
              </Button>
              <Button variant="primary" loading={update.isPending} onClick={saveDate}>
                Save
              </Button>
            </>
          }
        >
          <Field label="Date" error={dateError ?? error}>
            {(id) => <DatePickerInput id={id} ariaLabel="Date" value={date} onChange={setDate} />}
          </Field>
        </Modal>
      )}
      {dialog === 'topics' && (
        <TopicSelectModal
          title={`Add topics to ${countText}`}
          saveLabel="Add"
          saving={update.isPending}
          error={error}
          onSelect={(topics) =>
            topics.length ? update.mutate({ addTopics: topics }) : setDialog(null)
          }
          onClose={() => setDialog(null)}
        />
      )}
    </div>
  );
}
