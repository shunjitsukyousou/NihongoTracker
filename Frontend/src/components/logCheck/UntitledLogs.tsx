import { useState } from 'react';
import type { UntitledGroup, UntitledLog } from '../../api/logCheckApi';
import { MEDIA_TYPE_LABELS } from '../../constants/labels';
import { useDateFormatting } from '../../hooks/useDateFormatting';
import { minutesText } from '../../stem/labels';
import { logCount } from '../../utils/moveLogs';
import { numberText } from '../../utils/numberText';
import { plural } from '../../utils/plural';
import MediaCover from '../home/MediaCover';
import MoveLogsModal from '../MoveLogsModal';
import Button from '../ui/Button';
import InfiniteScrollSentinel from '../ui/InfiniteScrollSentinel';

const amountText = (count: number | null | undefined, one: string, many: string) =>
  count ? `${numberText(count)} ${plural(count, one, many)}` : null;

const amountsOf = (log: UntitledLog) =>
  [
    log.time ? minutesText(log.time) : null,
    amountText(log.episodes, 'episode', 'episodes'),
    amountText(log.pages, 'page', 'pages'),
    amountText(log.chars, 'character', 'characters'),
    log.volume ? `volume ${log.volume}` : null,
  ]
    .filter(Boolean)
    .join(', ');

function Group({ type, name, logs }: UntitledGroup) {
  const { formatDateOnly } = useDateFormatting();
  // The logs that the owner took out. A new log of the group is always in.
  const [left, setLeft] = useState<ReadonlySet<string>>(new Set());
  const [isChoosing, setIsChoosing] = useState(false);
  const [isSearching, setIsSearching] = useState(false);
  const dateOf = (log: UntitledLog) => (log.unknownDate ? 'Unknown date' : formatDateOnly(log.date));
  const chosen = logs.filter((log) => !left.has(log._id));
  const title = name || 'Untitled Log';

  const toggle = (id: string) =>
    setLeft((current) => {
      const next = new Set(current);
      if (!next.delete(id)) next.add(id);
      return next;
    });

  return (
    <article className="surface space-y-3 p-4" aria-label={`${title}, ${MEDIA_TYPE_LABELS[type]}`}>
      <div className="flex flex-wrap items-center gap-3">
        <MediaCover type={type} className="h-14 w-10" />
        <div className="min-w-0 flex-1 basis-40">
          <h2 className="line-clamp-2 font-semibold break-words">{title}</h2>
          <p className="text-sm text-base-content/70">
            {[MEDIA_TYPE_LABELS[type], logs.length > 1 ? logCount(logs.length) : amountsOf(logs[0]), dateOf(logs[0])].filter(Boolean).join(', ')}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {logs.length > 1 && (
            <Button size="sm" appearance="ghost" aria-expanded={isChoosing} onClick={() => setIsChoosing(!isChoosing)}>
              Choose logs
            </Button>
          )}
          <Button size="sm" variant="primary" disabled={!chosen.length} onClick={() => setIsSearching(true)}>
            {chosen.length < logs.length ? `Find the title of ${numberText(chosen.length)}` : 'Find the title'}
          </Button>
        </div>
      </div>
      {isChoosing && (
        <ul className="max-h-80 space-y-1 overflow-y-auto">
          {logs.map((log) => (
            <li key={log._id}>
              <label className="flex cursor-pointer items-center gap-3 rounded-field px-2 py-1 text-sm hover:bg-base-200">
                <input
                  type="checkbox"
                  className="checkbox checkbox-primary checkbox-sm"
                  checked={!left.has(log._id)}
                  onChange={() => toggle(log._id)}
                />
                <span className="tabular-nums">{[dateOf(log), amountsOf(log)].filter(Boolean).join(', ')}</span>
              </label>
            </li>
          ))}
        </ul>
      )}
      {isSearching && (
        <MoveLogsModal
          source={{ ids: chosen.map((log) => log._id) }}
          title="Find the title"
          query={name}
          type={type}
          onClose={() => setIsSearching(false)}
          onMoved={() => setLeft(new Set())}
        />
      )}
    </article>
  );
}

interface UntitledLogsProps {
  groups: UntitledGroup[];
  hasNextPage: boolean;
  isFetchingNextPage: boolean;
  onLoadMore: () => void;
}

/** The names that have no title yet. Nothing links until the owner confirms it. */
export default function UntitledLogs({ groups, ...more }: UntitledLogsProps) {
  if (!groups.length && !more.hasNextPage)
    return <p className="surface-muted p-6 text-center text-base-content/70">No logs without a title.</p>;
  return (
    <div className="space-y-3">
      {groups.map((group) => (
        <Group key={`${group.type}:${group.name || group.logs[0]._id}`} {...group} />
      ))}
      <InfiniteScrollSentinel {...more} />
    </div>
  );
}
