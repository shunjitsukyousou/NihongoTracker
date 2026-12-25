import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { GraduationCap, Undo2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { toast } from 'react-toastify';
import {
  getDeletedLogsFn,
  getDeletedStemLogsFn,
  restoreLogsFn,
  restoreStemLogsFn,
  type DeletedLog,
} from '../api/deletedLogsApi';
import StudyScopeSwitch from '../components/StudyScopeSwitch';
import Button from '../components/ui/Button';
import PageContainer from '../components/ui/PageContainer';
import QueryError from '../components/ui/QueryError';
import { PageLoader } from '../components/ui/Spinner';
import { MEDIA_TYPE_LABELS } from '../constants/labels';
import { mediaTypeConfig } from '../constants/mediaTypeConfig';
import { usePhoneAccess } from '../hooks/usePhoneAccess';
import { useDateFormatting } from '../hooks/useDateFormatting';
import { minutesText } from '../stem/labels';
import { stemKeys } from '../stem/queryKeys';
import type { DeletedLogView } from '../stem/types';
import { useStudyScope } from '../store/studyScope';
import { getApiErrorMessage } from '../utils/apiError';
import { groupDeletes, type DeleteGroup } from '../utils/deletedLogs';
import { logLanguage } from '../utils/immersionLanguages';
import { getMediaDisplayTitle, textLang } from '../utils/mediaTitle';
import { numberText } from '../utils/numberText';
import { plural } from '../utils/plural';

/** A delete can have thousands of logs. */
const SHOWN = 10;

type Row = { side: 'languages'; deletedAt: string; log: DeletedLog } | { side: 'stem'; deletedAt: string; log: DeletedLogView };

function RowText({ row }: { row: Row }) {
  const { formatDateOnly } = useDateFormatting();
  const date = formatDateOnly(row.log.date);
  if (row.side === 'stem') {
    const { resource, topics, minutes, tries } = row.log;
    const facts = [date, minutes && minutesText(minutes), tries && `${tries} ${plural(tries, 'try', 'tries')}`];
    return (
      <>
        <GraduationCap className="h-5 w-5 shrink-0 text-accent" aria-label="STEM" />
        <div className="min-w-0 flex-1">
          <p className="font-semibold break-words">{resource ?? (topics.join(', ') || 'Study')}</p>
          <p className="text-sm text-base-content/70">{facts.filter(Boolean).join(' · ')}</p>
        </div>
      </>
    );
  }
  const { log } = row;
  const label = MEDIA_TYPE_LABELS[log.type];
  const { icon: Icon, color } = mediaTypeConfig(log.type);
  const title = getMediaDisplayTitle(log.media, log.mediaTitle || log.description || label);
  return (
    <>
      <Icon className={`h-5 w-5 shrink-0 ${color}`} aria-label={label} />
      <div className="min-w-0 flex-1">
        <p className="font-semibold break-words" lang={textLang(title, log.media?.originalLanguage || logLanguage(log))}>
          {title}
        </p>
        <p className="text-sm text-base-content/70">{`${date} · ${numberText(log.xp)} XP`}</p>
      </div>
    </>
  );
}

function DeletedGroup({ group }: { group: DeleteGroup<Row> }) {
  const queryClient = useQueryClient();
  const { formatDateTime } = useDateFormatting();
  const [showsAll, setShowsAll] = useState(false);
  const { logs } = group;
  const restore = useMutation({
    mutationFn: (ids: string[]) => (logs[0].side === 'stem' ? restoreStemLogsFn(ids) : restoreLogsFn(ids)),
    onSuccess: ({ restoredCount }, ids) => {
      const missing = ids.length - restoredCount;
      const text = `${numberText(restoredCount)} ${plural(restoredCount, 'log is', 'logs are')} back.`;
      toast.success(missing ? `${text} The app had the other ${numberText(missing)} again.` : text);
    },
    onError: (error) => toast.error(getApiErrorMessage(error)),
    // A log changes most totals and lists, and a title can come back too.
    onSettled: () => queryClient.invalidateQueries(),
  });
  const title = `Deleted ${formatDateTime(group.deletedAt)}`;
  return (
    <section className="surface p-4" aria-label={title}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-base-content/70">{title}</h2>
        {logs.length > 1 && (
          <Button size="sm" appearance="outline" disabled={restore.isPending} onClick={() => restore.mutate(logs.map(({ log }) => log._id))}>
            {`Restore all ${numberText(logs.length)}`}
          </Button>
        )}
      </div>
      <ul className="divide-y divide-base-content/10">
        {(showsAll ? logs : logs.slice(0, SHOWN)).map((row) => (
          <li key={row.log._id} className="flex items-center gap-3 py-3">
            <RowText row={row} />
            <Button size="sm" appearance="ghost" disabled={restore.isPending} onClick={() => restore.mutate([row.log._id])}>
              <Undo2 className="h-4 w-4" aria-hidden="true" />
              Restore
            </Button>
          </li>
        ))}
      </ul>
      {!showsAll && logs.length > SHOWN && (
        <Button size="sm" appearance="ghost" onClick={() => setShowsAll(true)}>
          {`Show all ${numberText(logs.length)}`}
        </Button>
      )}
    </section>
  );
}

/** The logs that the owner deleted on this computer, to bring them back. */
export default function DeletedLogsScreen() {
  const scope = useStudyScope();
  const { data: computer } = usePhoneAccess();
  // Many screens delete logs, so read the lists again at each visit.
  const fresh = { refetchOnMount: 'always', meta: { silentError: true } } as const;
  const languages = useQuery({ queryKey: ['logs', 'deleted'], queryFn: getDeletedLogsFn, enabled: scope !== 'stem', ...fresh });
  const stem = useQuery({ queryKey: stemKeys.deletedLogs, queryFn: getDeletedStemLogsFn, enabled: scope !== 'languages', ...fresh });
  const queries = [...(scope === 'stem' ? [] : [languages]), ...(scope === 'languages' ? [] : [stem])];
  const failed = queries.find((query) => query.isError);
  const rows: Row[] = [
    ...(scope === 'stem' ? [] : (languages.data ?? [])).map((log) => ({ side: 'languages' as const, deletedAt: log.deletedAt, log })),
    ...(scope === 'languages' ? [] : (stem.data ?? [])).map((log) => ({ side: 'stem' as const, deletedAt: log.deletedAt, log })),
  ];

  return (
    <PageContainer width="md" className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold sm:text-3xl">Deleted logs</h1>
        <StudyScopeSwitch />
      </div>
      <p className="text-sm text-base-content/70">Logs that you deleted on this computer stay here for 30 days.</p>
      {computer && (
        <Link to="/bring-back" className="link link-primary text-sm">
          Look in a backup
        </Link>
      )}
      {failed ? (
        <QueryError error={failed.error} onRetry={() => queries.forEach((query) => void query.refetch())} retrying={queries.some((query) => query.isFetching)} />
      ) : queries.some((query) => query.isPending) ? (
        <PageLoader />
      ) : rows.length ? (
        groupDeletes(rows).map((group) => <DeletedGroup key={group.key} group={group} />)
      ) : (
        <p className="surface p-6 text-center text-base-content/70">No deleted logs.</p>
      )}
    </PageContainer>
  );
}
