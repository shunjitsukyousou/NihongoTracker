import { useState, type ReactNode } from 'react';
import { Archive, ArchiveRestore, FolderTree, Merge, Pencil, Trash2 } from 'lucide-react';
import { deleteStemTopicFn, mergeStemTopicFn, updateStemTopicFn } from '../api/stemApi';
import type { MenuAction } from '../components/ui/ActionMenu';
import { getApiErrorMessage } from '../utils/apiError';
import { confirmDialog } from '../utils/confirmDialog';
import TopicEditModal from './components/TopicEditModal';
import TopicSelectModal from './components/TopicSelectModal';
import { useStemChange, useStemTopics, useTopicNotes } from './queries';
import { canHold, MAX_LEVEL } from './topicTree';
import type { StemTopic, TopicChange } from './types';

interface TopicActionsOptions {
  onMoved?: (parents: string[]) => void;
  /** `into` is the topic that stays. */
  onMerged?: (into: string) => void;
  onDeleted?: (topic: StemTopic) => void;
}

/** The menu of a topic, for the tree and the page of a topic. Render `dialogs` once. */
export function useTopicActions({ onMoved, onMerged, onDeleted }: TopicActionsOptions = {}): {
  actionsOf: (topic: StemTopic) => MenuAction[];
  dialogs: ReactNode;
} {
  const { tree } = useStemTopics();
  const { data: notes } = useTopicNotes();
  const [dialog, setDialog] = useState<{
    kind: 'edit' | 'move' | 'merge';
    topic: StemTopic;
  } | null>(null);
  const close = () => setDialog(null);

  const change = useStemChange((input: { topic: StemTopic; change: TopicChange }) =>
    updateStemTopicFn(input.topic, input.change),
  );
  const move = useStemChange(
    (input: { topic: StemTopic; parents: string[] }) =>
      updateStemTopicFn(input.topic, { parents: input.parents }),
    {
      showsError: true,
      onSuccess: (_, { parents }) => {
        onMoved?.(parents);
        close();
      },
    },
  );
  const merge = useStemChange(
    (input: { id: string; into: string }) => mergeStemTopicFn(input.id, input.into),
    {
      onSuccess: (_, { into }) => onMerged?.(into),
    },
  );
  const remove = useStemChange((topic: StemTopic) => deleteStemTopicFn(topic), {
    onSuccess: (_, topic) => onDeleted?.(topic),
  });

  const askDelete = async (topic: StemTopic) => {
    const where = topic.parents
      .map((id) => tree.get(id)?.name)
      .filter(Boolean)
      .join(' and ');
    const message = where
      ? `Its logs, exercises, and lower topics move to ${where}.`
      : 'Its logs and exercises stay, but they lose this subject.';
    const lost = notes?.[topic._id] ? ' You lose its note.' : '';
    if (await confirmDialog(message + lost, { title: `Delete “${topic.name}”?`, destructive: true }))
      remove.mutate(topic);
  };
  const askMerge = async (topic: StemTopic, into: string) => {
    close();
    const target = tree.get(into)?.name;
    const confirmed = await confirmDialog(
      `Its logs, exercises, note, and lower topics move to ${target}. You cannot undo this.`,
      { title: `Merge “${topic.name}” into “${target}”?`, confirmLabel: 'Merge' },
    );
    if (confirmed) merge.mutate({ id: topic._id, into });
  };

  const actionsOf = (topic: StemTopic): MenuAction[] => [
    { label: 'Edit', icon: Pencil, onSelect: () => setDialog({ kind: 'edit', topic }) },
    {
      label: 'Change parents',
      icon: FolderTree,
      onSelect: () => {
        move.reset();
        setDialog({ kind: 'move', topic });
      },
    },
    { label: 'Merge into', icon: Merge, onSelect: () => setDialog({ kind: 'merge', topic }) },
    {
      label: topic.archived ? 'Restore from archive' : 'Archive',
      icon: topic.archived ? ArchiveRestore : Archive,
      onSelect: () => change.mutate({ topic, change: { archived: !topic.archived } }),
    },
    { label: 'Delete', icon: Trash2, destructive: true, onSelect: () => void askDelete(topic) },
  ];

  const dialogs = (
    <>
      {dialog?.kind === 'edit' && <TopicEditModal topic={dialog.topic} onClose={close} />}
      {dialog?.kind === 'move' && (
        <TopicSelectModal
          title={`Parents of “${dialog.topic.name}”`}
          hint="Without a parent, it becomes a subject."
          selected={dialog.topic.parents}
          isDisabled={(parent, current) => !canHold(current, parent, dialog.topic._id)}
          saveLabel="Save"
          saving={move.isPending}
          error={move.error ? getApiErrorMessage(move.error) : undefined}
          onSelect={(parents) => move.mutate({ topic: dialog.topic, parents })}
          onClose={close}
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
          onClose={close}
        />
      )}
    </>
  );
  return { actionsOf, dialogs };
}
