import { useEffect, useRef, useState } from 'react';
import {
  Archive,
  ArchiveRestore,
  ArrowDown,
  ArrowUp,
  ChevronRight,
  FolderTree,
  Link2,
  Merge,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  addStemTopicFn,
  deleteStemTopicFn,
  mergeStemTopicFn,
  orderStemTopicsFn,
  updateStemTopicFn,
} from '../../api/stemApi';
import ActionMenu, { type MenuAction } from '../../components/ui/ActionMenu';
import Button from '../../components/ui/Button';
import { BTN } from '../../components/ui/buttons';
import QueryError from '../../components/ui/QueryError';
import { PageLoader } from '../../components/ui/Spinner';
import { getApiErrorMessage } from '../../utils/apiError';
import { confirmDialog } from '../../utils/confirmDialog';
import { isMobileApp } from '../../utils/nativeRuntime';
import TopicDot from '../components/TopicDot';
import TopicEditModal from '../components/TopicEditModal';
import TopicSelectModal from '../components/TopicSelectModal';
import { accuracyText, minutesText } from '../labels';
import { useStemChange, useStemTopics } from '../queries';
import { canHold, foldName, MAX_LEVEL, moveSibling } from '../topicTree';
import type { StemTopic, TopicChange } from '../types';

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

type Dialog = { kind: 'edit' | 'move' | 'merge'; topic: StemTopic };
type Row =
  | { kind: 'topic'; key: string; topic: StemTopic; parent: string | null; depth: number; open: boolean; hasBelow: boolean }
  | { kind: 'new'; key: string; parent: string | null; depth: number };

const INDENT = ['pl-0', 'pl-6', 'pl-12', 'pl-18'];

export default function TopicTreeScreen() {
  const { tree, data, isError, error, isFetching, refetch } = useStemTopics();
  const [open, setOpen] = useOpenBranches();
  const [showArchived, setShowArchived] = useState(false);
  const [text, setText] = useState('');
  /** The parent that gets a new topic. `root` is for a subject. */
  const [adding, setAdding] = useState<string | null>(null);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const closeDialog = () => setDialog(null);

  const change = useStemChange((input: { id: string; change: TopicChange }) => updateStemTopicFn(input.id, input.change));
  const move = useStemChange((input: { id: string; parents: string[] }) => updateStemTopicFn(input.id, { parents: input.parents }), {
    showsError: true,
    onSuccess: (_, { parents }) => {
      setOpen((ids) => [...new Set([...ids, ...parents])]);
      closeDialog();
    },
  });
  const merge = useStemChange((input: { id: string; into: string }) => mergeStemTopicFn(input.id, input.into));
  const remove = useStemChange(deleteStemTopicFn);
  const order = useStemChange(orderStemTopicsFn);

  if (!data) return isError ? <QueryError error={error} onRetry={() => void refetch()} retrying={isFetching} /> : <PageLoader />;

  const isVisible = (topic: StemTopic) => showArchived || !topic.archived;
  const words = foldName(text);
  const matches = (topic: StemTopic): boolean =>
    foldName(topic.name).includes(words) || tree.below(topic._id).some((below) => isVisible(below) && matches(below));

  const rowsBelow = (parent: string | null, depth: number, path: string): Row[] => {
    const rows = tree
      .below(parent)
      .filter((topic) => isVisible(topic) && (!words || matches(topic)))
      .flatMap((topic): Row[] => {
        const key = `${path}/${topic._id}`;
        const hasBelow = tree.below(topic._id).some(isVisible);
        const isOpen = Boolean(words) || open.includes(topic._id) || adding === topic._id;
        const row: Row = { kind: 'topic', key, topic, parent, depth, open: isOpen, hasBelow };
        return isOpen ? [row, ...rowsBelow(topic._id, depth + 1, key)] : [row];
      });
    if (adding === (parent ?? 'root')) rows.push({ kind: 'new', key: `${path}/new`, parent, depth });
    return rows;
  };
  const rows = rowsBelow(null, 0, '');
  const archived = data.filter((topic) => topic.archived).length;

  const toggle = (id: string) =>
    setOpen((ids) => (ids.includes(id) ? ids.filter((other) => other !== id) : [...ids, id]));
  const parentNames = (topic: StemTopic) =>
    topic.parents.map((id) => tree.get(id)?.name).filter(Boolean).join(' and ');

  const askDelete = async (topic: StemTopic) => {
    const where = parentNames(topic);
    const message = where
      ? `Its logs, exercises, and lower topics move to ${where}.`
      : 'Its logs and exercises stay, but they lose this subject.';
    if (await confirmDialog(message, { title: `Delete “${topic.name}”?`, destructive: true })) remove.mutate(topic._id);
  };
  const askMerge = async (topic: StemTopic, into: string) => {
    closeDialog();
    const target = tree.get(into)?.name;
    const confirmed = await confirmDialog(
      `Its logs, exercises, and lower topics move to ${target}. You cannot undo this.`,
      { title: `Merge “${topic.name}” into “${target}”?`, confirmLabel: 'Merge' },
    );
    if (confirmed) merge.mutate({ id: topic._id, into });
  };

  const actionsOf = (topic: StemTopic, parent: string | null): MenuAction[] => {
    const step = (by: -1 | 1) => moveSibling(tree.below(parent), topic._id, by, isVisible);
    const [up, down] = [step(-1), step(1)];
    return [
      ...(topic.level < MAX_LEVEL
        ? [{ label: 'Add below', icon: Plus, onSelect: () => setAdding(topic._id) }]
        : []),
      { label: 'Edit', icon: Pencil, onSelect: () => setDialog({ kind: 'edit', topic }) },
      {
        label: 'Change parents',
        icon: FolderTree,
        onSelect: () => {
          move.reset();
          setDialog({ kind: 'move', topic });
        },
      },
      ...(words
        ? []
        : [
            { label: 'Move up', icon: ArrowUp, disabled: !up || order.isPending, onSelect: () => up && order.mutate(up) },
            { label: 'Move down', icon: ArrowDown, disabled: !down || order.isPending, onSelect: () => down && order.mutate(down) },
          ]),
      { label: 'Merge into', icon: Merge, onSelect: () => setDialog({ kind: 'merge', topic }) },
      {
        label: topic.archived ? 'Restore from archive' : 'Archive',
        icon: topic.archived ? ArchiveRestore : Archive,
        onSelect: () => change.mutate({ id: topic._id, change: { archived: !topic.archived } }),
      },
      { label: 'Delete', icon: Trash2, destructive: true, onSelect: () => void askDelete(topic) },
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
          <span className="w-8" />
        </div>
        <ul className="divide-y divide-base-300/60">
          {rows.map((row) =>
            row.kind === 'new' ? (
              <li key={row.key} className="px-3 py-2">
                <div className={INDENT[row.depth]}>
                  <NewTopic
                    key={row.parent ?? 'root'}
                    parent={row.parent}
                    label={row.parent ? `New topic below ${tree.get(row.parent)?.name}` : 'New subject'}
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
                color={tree.color(row.topic._id)}
                otherParents={row.topic.parents.filter((id) => id !== row.parent).map((id) => tree.get(id)?.name ?? '')}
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

      {dialog?.kind === 'edit' && <TopicEditModal topic={dialog.topic} onClose={closeDialog} />}
      {dialog?.kind === 'move' && (
        <TopicSelectModal
          title={`Parents of “${dialog.topic.name}”`}
          hint="Without a parent, it becomes a subject."
          selected={dialog.topic.parents}
          isDisabled={(parent, current) => !canHold(current, parent, dialog.topic._id)}
          saveLabel="Save"
          saving={move.isPending}
          error={move.error ? getApiErrorMessage(move.error) : undefined}
          onSelect={(parents) => move.mutate({ id: dialog.topic._id, parents })}
          onClose={closeDialog}
        />
      )}
      {dialog?.kind === 'merge' && (
        <TopicSelectModal
          title={`Merge “${dialog.topic.name}” into`}
          single
          isDisabled={(target, current) =>
            target._id === dialog.topic._id ||
            current.isBelow(target._id, dialog.topic._id) ||
            target.level + current.height(dialog.topic._id) - 1 > MAX_LEVEL
          }
          onSelect={([into]) => void askMerge(dialog.topic, into)}
          onClose={closeDialog}
        />
      )}
    </div>
  );
}

function TopicRow({
  row: { topic, depth, open, hasBelow },
  color,
  otherParents,
  actions,
  canToggle,
  onToggle,
}: {
  row: Extract<Row, { kind: 'topic' }>;
  color: string | null;
  otherParents: string[];
  actions: MenuAction[];
  canToggle: boolean;
  onToggle: () => void;
}) {
  const time = topic.minutes ? minutesText(topic.minutes) : null;
  const accuracy = accuracyText(topic.exercises);
  const summary = [time, topic.exercises.tried ? `${topic.exercises.tried} exercises` : null, accuracy && `${accuracy} right`];
  const name = (
    <>
      <span className="flex h-8 w-6 shrink-0 items-center justify-center">
        {hasBelow && (
          <ChevronRight
            aria-hidden="true"
            className={open ? 'h-4 w-4 rotate-90 transition-transform motion-reduce:transition-none' : 'h-4 w-4 transition-transform motion-reduce:transition-none'}
          />
        )}
      </span>
      <TopicDot color={color} />
      <span className={depth === 0 ? 'min-w-0 truncate font-semibold' : 'min-w-0 truncate'}>{topic.name}</span>
      {otherParents.length > 0 && (
        <span className="flex shrink-0 text-base-content/70" title={`Also below ${otherParents.join(' and ')}`}>
          <Link2 className="h-4 w-4" aria-hidden="true" />
          <span className="sr-only">Also below {otherParents.join(' and ')}</span>
        </span>
      )}
      {topic.archived && <span className="badge badge-sm shrink-0">Archived</span>}
    </>
  );
  return (
    <li className="flex items-center gap-3 px-3 py-1.5 hover:bg-base-200/60">
      <div className={`min-w-0 flex-1 ${INDENT[depth]}`}>
        {hasBelow && canToggle ? (
          <button
            type="button"
            aria-expanded={open}
            onClick={onToggle}
            className="flex w-full min-w-0 cursor-pointer items-center gap-2.5 rounded-field text-left"
          >
            {name}
          </button>
        ) : (
          <div className="flex min-w-0 items-center gap-2.5">{name}</div>
        )}
        {summary.some(Boolean) && (
          <p className="pl-8.5 text-xs text-base-content/70 sm:hidden">{summary.filter(Boolean).join(' · ')}</p>
        )}
      </div>
      <span className="hidden w-24 text-right text-sm tabular-nums sm:block">{time ?? '-'}</span>
      <span className="hidden w-24 text-right text-sm tabular-nums sm:block">{topic.exercises.tried || '-'}</span>
      <span className="hidden w-24 text-right text-sm tabular-nums sm:block">{accuracy ?? '-'}</span>
      <ActionMenu label={`Options for ${topic.name}`} title={topic.name} actions={actions} />
    </li>
  );
}

/** A name field in the tree. Enter saves the topic and starts the next one. */
function NewTopic({ parent, label, onClose }: { parent: string | null; label: string; onClose: () => void }) {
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
