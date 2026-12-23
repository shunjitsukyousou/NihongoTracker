import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowDown,
  ArrowUp,
  ChevronRight,
  Link2,
  NotebookPen,
  Plus,
  Search,
  X,
} from 'lucide-react';
import { addStemTopicFn, orderStemTopicsFn } from '../../api/stemApi';
import ActionMenu, { type MenuAction } from '../../components/ui/ActionMenu';
import Button from '../../components/ui/Button';
import { BTN } from '../../components/ui/buttons';
import QueryError from '../../components/ui/QueryError';
import { PageLoader } from '../../components/ui/Spinner';
import type { LevelNode } from '../../api/levelsApi';
import { useLevels } from '../../hooks/useLevels';
import { numberText } from '../../utils/numberText';
import { getApiErrorMessage } from '../../utils/apiError';
import { isMobileApp } from '../../utils/nativeRuntime';
import TopicDot from '../components/TopicDot';
import WaitingBadge from '../components/WaitingBadge';
import { accuracyText, minutesText } from '../labels';
import { useStemChange, useStemTopics } from '../queries';
import { foldName, MAX_LEVEL, moveSibling } from '../topicTree';
import type { StemTopic } from '../types';
import { useTopicActions } from '../useTopicActions';

const OPEN_KEY = 'nihongo:stem:open-topics';

function readOpen(): string[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(OPEN_KEY) ?? '[]');
    return Array.isArray(saved) ? saved.filter((id) => typeof id === 'string') : [];
  } catch {
    return [];
  }
}

/** The branches that this device keeps open. */
function useOpenBranches() {
  const [open, setOpen] = useState(readOpen);
  useEffect(() => {
    try {
      localStorage.setItem(OPEN_KEY, JSON.stringify(open));
    } catch {
      /* Without storage, the branches stay open until the page closes. */
    }
  }, [open]);
  return [open, setOpen] as const;
}

type Row =
  | {
      kind: 'topic';
      key: string;
      topic: StemTopic;
      parent: string | null;
      depth: number;
      open: boolean;
      hasBelow: boolean;
    }
  /** The XP of exercises that have the parent itself, and no topic below it. */
  | { kind: 'rest'; key: string; topic: StemTopic; depth: number; xp: number }
  | { kind: 'new'; key: string; parent: string | null; depth: number };

const INDENT = ['pl-0', 'pl-6', 'pl-12', 'pl-18'];

export default function TopicTreeScreen() {
  const { data: levels } = useLevels();
  const { tree, data, isError, error, isFetching, refetch } = useStemTopics();
  const [open, setOpen] = useOpenBranches();
  const [showArchived, setShowArchived] = useState(false);
  const [text, setText] = useState('');
  /** The parent that gets a new topic. `root` is for a subject. */
  const [adding, setAdding] = useState<string | null>(null);
  const navigate = useNavigate();

  const { actionsOf: topicActions, dialogs } = useTopicActions({
    onMoved: (parents) => setOpen((ids) => [...new Set([...ids, ...parents])]),
  });
  const order = useStemChange(orderStemTopicsFn);

  if (!data)
    return isError ? (
      <QueryError error={error} onRetry={() => void refetch()} retrying={isFetching} />
    ) : (
      <PageLoader />
    );

  const isVisible = (topic: StemTopic) => showArchived || !topic.archived;
  const words = foldName(text);
  const matches = (topic: StemTopic): boolean =>
    foldName(topic.name).includes(words) ||
    tree.below(topic._id).some((below) => isVisible(below) && matches(below));

  const rowsBelow = (parent: string | null, depth: number, path: string): Row[] => {
    const rows = tree
      .below(parent)
      .filter((topic) => isVisible(topic) && (!words || matches(topic)))
      .flatMap((topic): Row[] => {
        const key = `${path}/${topic._id}`;
        const hasBelow = tree.below(topic._id).some(isVisible);
        const isOpen = Boolean(words) || open.includes(topic._id) || adding === topic._id;
        const row: Row = { kind: 'topic', key, topic, parent, depth, open: isOpen, hasBelow };
        if (!isOpen) return [row];
        const xp = hasBelow && !words ? (levels?.stem.topics[topic._id]?.ownXp ?? 0) : 0;
        const rest: Row[] = xp > 0 ? [{ kind: 'rest', key: `${key}/rest`, topic, depth: depth + 1, xp }] : [];
        return [row, ...rowsBelow(topic._id, depth + 1, key), ...rest];
      });
    if (adding === (parent ?? 'root'))
      rows.push({ kind: 'new', key: `${path}/new`, parent, depth });
    return rows;
  };
  const rows = rowsBelow(null, 0, '');
  const archived = data.filter((topic) => topic.archived).length;

  const toggle = (id: string) =>
    setOpen((ids) => (ids.includes(id) ? ids.filter((other) => other !== id) : [...ids, id]));

  const actionsOf = (topic: StemTopic, parent: string | null): MenuAction[] => {
    const step = (by: -1 | 1) => moveSibling(tree.below(parent), topic._id, by, isVisible);
    const [up, down] = [step(-1), step(1)];
    return [
      { label: 'Log', icon: NotebookPen, onSelect: () => navigate(`/stem/log?topic=${topic._id}`) },
      ...(topic.level < MAX_LEVEL
        ? [{ label: 'Add below', icon: Plus, onSelect: () => setAdding(topic._id) }]
        : []),
      ...(words
        ? []
        : [
            {
              label: 'Move up',
              icon: ArrowUp,
              disabled: !up || order.isPending,
              onSelect: () => up && order.mutate(up),
            },
            {
              label: 'Move down',
              icon: ArrowDown,
              disabled: !down || order.isPending,
              onSelect: () => down && order.mutate(down),
            },
          ]),
      ...topicActions(topic),
    ];
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className={isMobileApp() ? 'sr-only' : 'text-3xl font-bold'}>Topics</h1>
        <Button
          variant="primary"
          onClick={() => {
            setText('');
            setAdding('root');
          }}
        >
          <Plus className="h-4 w-4" />
          Subject
        </Button>
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <label className="input min-w-56 flex-1 focus-within:input-primary">
          <Search className="h-4 w-4 shrink-0 text-base-content/70" aria-hidden="true" />
          <input
            type="search"
            className="grow"
            placeholder="Filter topics"
            aria-label="Filter topics"
            value={text}
            onChange={(event) => {
              setAdding(null);
              setText(event.target.value);
            }}
          />
        </label>
        {archived > 0 && (
          <label className="flex cursor-pointer items-center gap-2 text-sm">
            <input
              type="checkbox"
              className="toggle toggle-sm toggle-primary"
              checked={showArchived}
              onChange={(event) => setShowArchived(event.target.checked)}
            />
            Show archived ({archived})
          </label>
        )}
      </div>

      <div className="surface overflow-hidden">
        <div className="hidden items-center gap-3 border-b border-base-300 px-3 py-2 text-xs font-semibold text-base-content/70 sm:flex">
          <span className="flex-1 pl-10">Topic</span>
          <span className="w-24 text-right">Time</span>
          <span className="w-24 text-right">Exercises</span>
          <span className="w-24 text-right">Right first try</span>
          <span className="w-14 text-right">Level</span>
          <span className="w-24 text-right">XP</span>
          <span className="w-8" />
        </div>
        <ul className="divide-y divide-base-300/60">
          {rows.map((row) =>
            row.kind === 'rest' ? (
              <li key={row.key} className="flex items-center gap-3 px-3 py-2 text-sm text-base-content/70">
                <span className={`min-w-0 flex-1 ${INDENT[row.depth]}`}>
                  <span className="block truncate pl-10">
                    {row.topic.name} ({row.topic.level === 1 ? 'no field' : 'no topic'})
                  </span>
                </span>
                <span className="w-24 text-right tabular-nums">{numberText(row.xp)}<span className="sm:hidden"> XP</span></span>
                <span className="w-8" />
              </li>
            ) : row.kind === 'new' ? (
              <li key={row.key} className="px-3 py-2">
                <div className={INDENT[row.depth]}>
                  <NewTopic
                    key={row.parent ?? 'root'}
                    parent={row.parent}
                    label={
                      row.parent ? `New topic below ${tree.get(row.parent)?.name}` : 'New subject'
                    }
                    onClose={() => {
                      if (row.parent) setOpen((ids) => [...new Set([...ids, row.parent!])]);
                      setAdding(null);
                    }}
                  />
                </div>
              </li>
            ) : (
              <TopicRow
                key={row.key}
                row={row}
                level={levels?.stem.topics[row.topic._id]}
                color={tree.color(row.topic._id)}
                otherParents={row.topic.parents
                  .filter((id) => id !== row.parent)
                  .map((id) => tree.get(id)?.name ?? '')}
                actions={actionsOf(row.topic, row.parent)}
                canToggle={!words}
                onToggle={() => toggle(row.topic._id)}
              />
            ),
          )}
        </ul>
        {!rows.length && (
          <p className="px-4 py-12 text-center text-base-content/70">
            {words ? 'No topic matches.' : 'No topics yet.'}
          </p>
        )}
      </div>

      {dialogs}
    </div>
  );
}

function TopicRow({
  row: { topic, depth, open, hasBelow },
  level,
  color,
  otherParents,
  actions,
  canToggle,
  onToggle,
}: {
  row: Extract<Row, { kind: 'topic' }>;
  level?: LevelNode;
  color: string | null;
  otherParents: string[];
  actions: MenuAction[];
  canToggle: boolean;
  onToggle: () => void;
}) {
  const time = topic.minutes ? minutesText(topic.minutes) : null;
  const accuracy = accuracyText(topic.exercises);
  const summary = [
    time,
    topic.exercises.tried ? `${topic.exercises.tried} exercises` : null,
    accuracy && `${accuracy} right`,
    level && `level ${level.level}`,
    level && `${numberText(level.xp)} XP`,
  ];
  const chevron = (
    <ChevronRight
      aria-hidden="true"
      className={
        open
          ? 'h-4 w-4 rotate-90 transition-transform motion-reduce:transition-none'
          : 'h-4 w-4 transition-transform motion-reduce:transition-none'
      }
    />
  );
  return (
    <li className="flex items-center gap-3 px-3 py-1.5 hover:bg-base-200/60">
      <div className={`min-w-0 flex-1 ${INDENT[depth]}`}>
        <div className="flex min-w-0 items-center gap-2">
          {hasBelow && canToggle ? (
            <button
              type="button"
              aria-expanded={open}
              aria-label={`Topics below ${topic.name}`}
              onClick={onToggle}
              className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-field hover:bg-base-300"
            >
              {chevron}
            </button>
          ) : (
            <span className="flex h-8 w-8 shrink-0 items-center justify-center">
              {hasBelow && chevron}
            </span>
          )}
          <TopicDot color={color} />
          <Link
            to={`/stem/topics/${topic._id}`}
            className={
              depth === 0
                ? 'min-w-0 truncate font-semibold hover:underline'
                : 'min-w-0 truncate hover:underline'
            }
          >
            {topic.name}
          </Link>
          {otherParents.length > 0 && (
            <span
              className="flex shrink-0 text-base-content/70"
              title={`Also below ${otherParents.join(' and ')}`}
            >
              <Link2 className="h-4 w-4" aria-hidden="true" />
              <span className="sr-only">Also below {otherParents.join(' and ')}</span>
            </span>
          )}
          <WaitingBadge record={topic} />
          {topic.archived && <span className="badge badge-sm shrink-0">Archived</span>}
        </div>
        {summary.some(Boolean) && (
          <p className="pl-10 text-xs text-base-content/70 sm:hidden">
            {summary.filter(Boolean).join(' · ')}
          </p>
        )}
      </div>
      <span className="hidden w-24 text-right text-sm tabular-nums sm:block">{time ?? '-'}</span>
      <span className="hidden w-24 text-right text-sm tabular-nums sm:block">
        {topic.exercises.tried || '-'}
      </span>
      <span className="hidden w-24 text-right text-sm tabular-nums sm:block">
        {accuracy ?? '-'}
      </span>
      <span className="hidden w-14 text-right text-sm tabular-nums sm:block">{level?.level ?? '-'}</span>
      <span className="hidden w-24 text-right text-sm tabular-nums sm:block">{level ? numberText(level.xp) : '-'}</span>
      <ActionMenu label={`Options for ${topic.name}`} title={topic.name} actions={actions} />
    </li>
  );
}

/** A name field in the tree. Enter saves the topic and starts the next one. */
function NewTopic({
  parent,
  label,
  onClose,
}: {
  parent: string | null;
  label: string;
  onClose: () => void;
}) {
  const [name, setName] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const add = useStemChange(addStemTopicFn, {
    showsError: true,
    onSuccess: () => {
      setName('');
      inputRef.current?.focus();
    },
  });
  useEffect(() => inputRef.current?.focus(), []);

  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        if (add.isPending) return;
        if (name.trim()) add.mutate({ name, parents: parent ? [parent] : [] });
        else inputRef.current?.focus();
      }}
    >
      <div className="flex items-center gap-2">
        <input
          ref={inputRef}
          className="input input-sm min-w-0 flex-1 focus:input-primary"
          aria-label={label}
          placeholder={label}
          value={name}
          maxLength={120}
          onChange={(event) => {
            setName(event.target.value);
            if (add.error) add.reset();
          }}
          onKeyDown={(event) => {
            if (event.key === 'Escape') onClose();
          }}
        />
        <Button type="submit" variant="primary" size="sm" loading={add.isPending}>
          Add
        </Button>
        <button type="button" className={BTN.icon} aria-label="Close" onClick={onClose}>
          <X className="h-4 w-4" />
        </button>
      </div>
      {add.error && (
        <p role="alert" className="mt-1 text-sm text-error">
          {getApiErrorMessage(add.error)}
        </p>
      )}
    </form>
  );
}
