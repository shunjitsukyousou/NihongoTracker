import { useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft, Check, Plus, Search } from 'lucide-react';
import { addStemTopicFn } from '../../api/stemApi';
import Button from '../../components/ui/Button';
import Modal from '../../components/ui/Modal';
import QueryError from '../../components/ui/QueryError';
import { PageLoader } from '../../components/ui/Spinner';
import { getApiErrorMessage } from '../../utils/apiError';
import { useStemChange, useStemTopics } from '../queries';
import { foldName, MAX_LEVEL, pathText, type TopicTree } from '../topicTree';
import type { StemTopic } from '../types';
import TopicDot from './TopicDot';

interface TopicSelectModalProps {
  title: string;
  /** One press selects a topic and closes the dialog. */
  single?: boolean;
  selected?: string[];
  isDisabled?: (topic: StemTopic, tree: TopicTree) => boolean;
  /** Offers to add a topic when no name matches. */
  allowNew?: boolean;
  /** The text of a row for no topic. */
  noneLabel?: string;
  hint?: string;
  saveLabel?: string;
  saving?: boolean;
  error?: string;
  onSelect: (topics: string[]) => void;
  onClose: () => void;
}

interface Row {
  topic: StemTopic;
  depth: number;
  key: string;
}

function treeRows(tree: TopicTree, isShown: (topic: StemTopic) => boolean): Row[] {
  const visit = (parent: string | null, depth: number, path: string): Row[] =>
    tree
      .below(parent)
      .filter(isShown)
      .flatMap((topic) => {
        const key = `${path}/${topic._id}`;
        return [{ topic, depth, key }, ...visit(topic._id, depth + 1, key)];
      });
  return visit(null, 0, '');
}

const INDENT = ['pl-3', 'pl-9', 'pl-15'];

/**
 * Selects topics from the tree. It renders in the page body, because a form can open it and a form
 * cannot contain another form.
 */
export default function TopicSelectModal({
  title,
  single = false,
  selected = [],
  isDisabled,
  allowNew = false,
  noneLabel,
  hint,
  saveLabel = 'Select',
  saving = false,
  error,
  onSelect,
  onClose,
}: TopicSelectModalProps) {
  const { tree, data, isError, error: loadError, refetch } = useStemTopics();
  const [checked, setChecked] = useState(selected);
  const [text, setText] = useState('');
  /** The name of a new topic while the user selects its parent. */
  const [newName, setNewName] = useState<string | null>(null);

  const add = useStemChange(addStemTopicFn, {
    showsError: true,
    onSuccess: (topic) => {
      setNewName(null);
      setText('');
      if (single) onSelect([topic._id]);
      else setChecked((ids) => [...ids, topic._id]);
    },
  });

  const words = foldName(text);
  const isShown = (topic: StemTopic) => !topic.archived || selected.includes(topic._id);
  const matches = words
    ? tree.all.filter((topic) => isShown(topic) && foldName(topic.name).includes(words))
    : [];
  const rows: Row[] = words
    ? matches.map((topic) => ({ topic, depth: 0, key: topic._id }))
    : treeRows(tree, isShown);
  const hasSameName = matches.some((topic) => foldName(topic.name) === words);
  const disabled = (topic: StemTopic) => isDisabled?.(topic, tree) ?? false;

  const press = (id: string) => {
    if (single) onSelect([id]);
    else setChecked((ids) => (ids.includes(id) ? ids.filter((other) => other !== id) : [...ids, id]));
  };
  const parents = treeRows(tree, (topic) => !topic.archived && topic.level < MAX_LEVEL);
  const message = add.error ? getApiErrorMessage(add.error) : error;

  return createPortal(
    <Modal
      open
      onClose={onClose}
      title={newName === null ? title : `Add “${newName}” below`}
      className="flex flex-col"
      actions={
        newName !== null ? (
          <Button
            appearance="ghost"
            onClick={() => {
              setNewName(null);
              add.reset();
            }}
          >
            <ArrowLeft className="h-4 w-4" />
            Back
          </Button>
        ) : single ? undefined : (
          <>
            <Button appearance="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button variant="primary" loading={saving} onClick={() => onSelect(checked)}>
              {saveLabel}
            </Button>
          </>
        )
      }
    >
      {newName === null && (
        <label className="input w-full focus-within:input-primary">
          <Search className="h-4 w-4 shrink-0 text-base-content/70" aria-hidden="true" />
          <input
            type="search"
            className="grow"
            placeholder="Filter topics"
            aria-label="Filter topics"
            value={text}
            onChange={(event) => setText(event.target.value)}
            onKeyDown={(event) => {
              if (event.key !== 'Enter') return;
              event.preventDefault();
              const first = matches.find((topic) => !disabled(topic));
              if (first) {
                press(first._id);
                setText('');
              } else if (allowNew && words && !hasSameName) {
                setNewName(text.trim());
              }
            }}
          />
        </label>
      )}
      {hint && newName === null && <p className="mt-2 text-sm text-base-content/70">{hint}</p>}
      {message && (
        <p role="alert" className="mt-2 text-sm text-error">
          {message}
        </p>
      )}
      <div className="mt-3 h-80 max-h-[50dvh] overflow-y-auto">
        {!data && !isError && <PageLoader />}
        {!data && isError && <QueryError error={loadError} onRetry={() => void refetch()} />}
        {newName !== null ? (
          <ul className="space-y-0.5">
            <li>
              <TopicRow
                name="No parent: a new subject"
                color={null}
                depth={0}
                disabled={add.isPending}
                onPress={() => add.mutate({ name: newName, parents: [] })}
              />
            </li>
            {parents.map(({ topic, depth, key }) => (
              <li key={key}>
                <TopicRow
                  name={topic.name}
                  color={tree.color(topic._id)}
                  depth={depth}
                  disabled={add.isPending}
                  onPress={() => add.mutate({ name: newName, parents: [topic._id] })}
                />
              </li>
            ))}
          </ul>
        ) : (
          <ul className="space-y-0.5">
            {noneLabel && !words && (
              <li>
                <TopicRow name={noneLabel} color={null} depth={0} onPress={() => onSelect([])} />
              </li>
            )}
            {rows.map(({ topic, depth, key }) => (
              <li key={key}>
                <TopicRow
                  name={topic.name}
                  path={
                    words && topic.parents.length
                      ? tree.paths(topic._id).map((path) => pathText(path.slice(0, -1))).join(', ')
                      : undefined
                  }
                  color={tree.color(topic._id)}
                  depth={depth}
                  checked={single ? selected.includes(topic._id) : checked.includes(topic._id)}
                  disabled={disabled(topic)}
                  onPress={() => press(topic._id)}
                />
              </li>
            ))}
            {data && words && !matches.length && !allowNew && (
              <li className="px-3 py-6 text-center text-base-content/70">No topic matches.</li>
            )}
            {data && allowNew && words && !hasSameName && (
              <li>
                <Button appearance="ghost" onClick={() => setNewName(text.trim())}>
                  <Plus className="h-4 w-4" />
                  Add “{text.trim()}”
                </Button>
              </li>
            )}
          </ul>
        )}
      </div>
    </Modal>,
    document.body,
  );
}

function TopicRow({
  name,
  path,
  color,
  depth,
  checked,
  disabled = false,
  onPress,
}: {
  name: string;
  path?: string;
  color: string | null;
  depth: number;
  checked?: boolean;
  disabled?: boolean;
  onPress: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={checked}
      disabled={disabled}
      onClick={onPress}
      className={`flex min-h-10 w-full items-center gap-2.5 rounded-field py-1.5 pr-3 text-left text-sm transition-colors enabled:cursor-pointer enabled:hover:bg-base-200 focus-visible:bg-base-200 disabled:opacity-40 ${INDENT[depth] ?? INDENT[2]} ${checked ? 'bg-primary/10 font-medium' : ''}`}
    >
      <TopicDot color={color} />
      <span className="min-w-0 flex-1">
        <span className="block truncate">{name}</span>
        {path && <span className="block truncate text-xs font-normal text-base-content/70">{path}</span>}
      </span>
      {checked && <Check className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />}
    </button>
  );
}
