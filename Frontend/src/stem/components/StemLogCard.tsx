import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ChevronDown, CircleHelp, Pencil, Trash2 } from 'lucide-react';
import { deleteStemLogFn } from '../../api/stemApi';
import ActionMenu from '../../components/ui/ActionMenu';
import { useDateFormatting } from '../../hooks/useDateFormatting';
import { confirmDialog } from '../../utils/confirmDialog';
import { numberText } from '../../utils/numberText';
import { plural } from '../../utils/plural';
import { exerciseName, minutesText, secondsText, SOURCE_LABELS, xpText } from '../labels';
import { useStemChange } from '../queries';
import { deleteLogsText, logTitle } from '../logText';
import { OFFLINE_STATUS_LABELS } from '../../constants/labels';
import { isWaitingId, type ListedLog } from '../waitingLogs';
import { lowestTopics, type TopicTree } from '../topicTree';
import type { StemLog, StemLogRow } from '../types';
import ResultMark from './ResultMark';
import TopicChips from './TopicChips';

function unitsText({ units, resource }: StemLog) {
  return resource?.kind === 'video'
    ? `${units} ${plural(units, 'video', 'videos')}`
    : `${units} ${plural(units, 'lecture', 'lectures')}`;
}

export default function StemLogCard({ log, tree }: { log: ListedLog; tree: TopicTree }) {
  const navigate = useNavigate();
  const { formatDateOnly } = useDateFormatting();
  const [open, setOpen] = useState(false);
  const remove = useStemChange(deleteStemLogFn);
  const { resource, exercises, pages, pageCount } = log;
  const title = logTitle(log, tree);
  const right = exercises.filter((row) => row.result === 'right').length;
  const count = pages ? pages.to - pages.from + 1 : pageCount;
  const numbers = [
    log.minutes ? minutesText(log.minutes) : null,
    pages && `p. ${pages.from === pages.to ? pages.from : `${pages.from} to ${pages.to}`}`,
    !pages && count ? `${count} ${plural(count, 'page', 'pages')}` : null,
    log.units ? unitsText(log) : null,
    log.xp ? `${numberText(log.xp)} XP` : null,
  ].filter(Boolean);

  const askDelete = async () => {
    if (
      await confirmDialog(deleteLogsText([log]), { title: 'Delete this log?', destructive: true })
    )
      remove.mutate(log._id);
  };

  return (
    <article className="surface space-y-2 p-4" aria-label={title}>
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <h3 className="font-semibold break-words">
            {resource && !resource.deleted ? (
              <Link to={`/stem/resources/${resource._id}`} className="hover:underline">
                {title}
              </Link>
            ) : (
              title
            )}
          </h3>
          {log.sectionNames.length > 0 && (
            <p className="text-sm break-words text-base-content/80">
              {log.sectionNames.join(', ')}
            </p>
          )}
        </div>
        <time dateTime={log.date} className="shrink-0 pt-1 text-xs text-base-content/70">
          {formatDateOnly(log.date)}
        </time>
        {log.offlineStatus ? (
          <span className="badge badge-warning badge-sm mt-1 shrink-0">
            {OFFLINE_STATUS_LABELS[log.offlineStatus]}
          </span>
        ) : <ActionMenu
          label={`Options for the log of ${title}`}
          title={title}
          actions={[
            { label: 'Edit', icon: Pencil, onSelect: () => navigate(`/stem/logs/${log._id}`) },
            { label: 'Delete', icon: Trash2, destructive: true, onSelect: () => void askDelete() },
          ]}
        />}
      </div>
      {resource && <TopicChips tree={tree} topics={lowestTopics(tree, log.allTopics)} />}
      {numbers.length > 0 && (
        <p className="text-sm text-base-content/80 tabular-nums">{numbers.join(' · ')}</p>
      )}
      {log.note && <p className="text-sm break-words whitespace-pre-line">{log.note}</p>}
      {exercises.length > 0 && (
        <>
          <button
            type="button"
            aria-expanded={open}
            className="btn btn-ghost btn-sm -ml-3"
            onClick={() => setOpen((value) => !value)}
          >
            {exercises.length} {plural(exercises.length, 'exercise', 'exercises')}, {right} right
            <ChevronDown
              aria-hidden="true"
              className={
                open
                  ? 'h-4 w-4 rotate-180 transition-transform motion-reduce:transition-none'
                  : 'h-4 w-4 transition-transform motion-reduce:transition-none'
              }
            />
          </button>
          {open && (
            <ul className="divide-y divide-base-300 rounded-box border border-base-300">
              {exercises.map((row) => (
                <LogRow key={row.attemptId} row={row} showSection={log.sectionNames.length !== 1} />
              ))}
            </ul>
          )}
        </>
      )}
    </article>
  );
}

function LogRow({ row, showSection }: { row: StemLogRow; showSection: boolean }) {
  const facts = [
    showSection && row.sectionName,
    `difficulty ${row.difficulty}`,
    row.source !== 'first' && SOURCE_LABELS[row.source].toLowerCase(),
    row.seconds && secondsText(row.seconds),
    row.xp > 0 && xpText(row.xp),
  ].filter(Boolean);
  return (
    <li className="px-3 py-2">
      <div className="flex items-center gap-2">
        <ResultMark result={row.result} />
        {isWaitingId(row.exerciseId) ? (
          <span className="min-w-0 text-sm font-medium break-words">{exerciseName(row.where)}</span>
        ) : (
          <Link
            to={`/stem/exercises/${row.exerciseId}`}
            className="min-w-0 text-sm font-medium break-words hover:underline"
          >
            {exerciseName(row.where)}
          </Link>
        )}
        {row.unsure && (
          <CircleHelp className="h-4 w-4 shrink-0 text-warning" role="img" aria-label="Unsure" />
        )}
        <span className="ml-auto text-right text-xs text-base-content/70">{facts.join(' · ')}</span>
      </div>
      {row.note && <p className="pl-6 text-xs break-words text-base-content/70">{row.note}</p>}
    </li>
  );
}
