import { useState } from 'react';
import MathText from '../../components/ui/MathText';
import { Link, useNavigate } from 'react-router-dom';
import { ChevronDown, CircleHelp, Pencil, Trash2 } from 'lucide-react';
import { deleteStemLogFn } from '../../api/stemApi';
import ActivityRow from '../../components/ActivityRow';
import ActionMenu from '../../components/ui/ActionMenu';
import { useDateFormatting } from '../../hooks/useDateFormatting';
import { confirmDialog } from '../../utils/confirmDialog';
import { readingAmounts } from '../../utils/logAmounts';
import { numberText } from '../../utils/numberText';
import { plural } from '../../utils/plural';
import { exerciseName, minutesText, secondsText, CAUSE_LABELS, SOURCE_LABELS, xpText } from '../labels';
import { useStemChange } from '../queries';
import { deleteLogsText, logTitle } from '../logText';
import { lowestTopics, type TopicTree } from '../topicTree';
import type { StemLog, StemLogRow } from '../types';
import ResourceCover from './ResourceCover';
import ResultMark from './ResultMark';
import TopicChips from './TopicChips';

function unitsText({ units, resource }: StemLog) {
  return resource?.kind === 'video'
    ? `${units} ${plural(units, 'video', 'videos')}`
    : `${units} ${plural(units, 'lecture', 'lectures')}`;
}

/** `isRow` gives the short form of the activity on Home and on the profile. */
export default function StemLogCard({ log, tree, isRow = false }: { log: StemLog; tree: TopicTree; isRow?: boolean }) {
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

  const menu = (
    <ActionMenu
      label={`Options for the log of ${title}`}
      actions={[
        { label: 'Edit', icon: Pencil, onSelect: () => navigate(`/stem/logs/${log._id}`) },
        { label: 'Delete', icon: Trash2, destructive: true, onSelect: () => void askDelete() },
      ]}
    />
  );
  const note = log.note && <p className="text-sm overflow-x-auto overflow-y-hidden break-words whitespace-pre-line"><MathText text={log.note} /></p>;
  const tries = exercises.length > 0 && (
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
  );

  if (isRow)
    return (
      <ActivityRow
        ariaLabel={title}
        cover={<ResourceCover kind={resource?.kind ?? 'other'} image={resource?.image ?? null} className="h-14 w-10" />}
        title={title}
        to={resource && !resource.deleted ? `/stem/resources/${resource._id}` : undefined}
        facts={['STEM', ...log.sectionNames, ...readingAmounts(log)]}
        dot="bg-accent"
        minutes={log.minutes}
        xp={log.xp > 0 && `+${numberText(log.xp)} XP`}
        menu={menu}
      >
        {note}
        {tries}
      </ActivityRow>
    );

  return (
    <article className="surface space-y-2 p-4" aria-label={title}>
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <h3 className="font-semibold break-words">
            {resource && !resource.deleted ? (
              <Link to={`/stem/resources/${resource._id}`} className="hover:underline">
                {resource.title}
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
        {menu}
      </div>
      {resource && <TopicChips tree={tree} topics={lowestTopics(tree, log.allTopics)} />}
      {numbers.length > 0 && (
        <p className="text-sm text-base-content/80 tabular-nums">{numbers.join(' · ')}</p>
      )}
      {note}
      {tries}
    </article>
  );
}

function LogRow({ row, showSection }: { row: StemLogRow; showSection: boolean }) {
  const facts = [
    showSection && row.sectionName,
    row.difficulty && `difficulty ${row.difficulty}`,
    row.cause && CAUSE_LABELS[row.cause].toLowerCase(),
    row.source !== 'first' && SOURCE_LABELS[row.source].toLowerCase(),
    row.seconds && secondsText(row.seconds),
    row.xp > 0 && xpText(row.xp),
  ].filter(Boolean);
  return (
    <li className="px-3 py-2">
      <div className="flex items-center gap-2">
        <ResultMark result={row.result} />
                  <Link
            to={`/stem/exercises/${row.exerciseId}`}
            className="min-w-0 text-sm font-medium break-words hover:underline"
          >
            {exerciseName(row.where)}
          </Link>
        {row.unsure && (
          <CircleHelp className="h-4 w-4 shrink-0 text-warning" role="img" aria-label="Unsure" />
        )}
        <span className="ml-auto text-right text-xs text-base-content/70">{facts.join(' · ')}</span>
      </div>
      {row.note && <p className="pl-6 text-xs break-words text-base-content/70"><MathText text={row.note} /></p>}
    </li>
  );
}
