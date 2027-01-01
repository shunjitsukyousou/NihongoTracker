import { useState } from 'react';
import { Pencil } from 'lucide-react';
import { setTopicNoteFn } from '../../api/stemApi';
import NoteTextarea from '../../components/notes/NoteTextarea';
import ReplacedTexts from '../../components/notes/ReplacedTexts';
import Button from '../../components/ui/Button';
import Field from '../../components/ui/Field';
import MathText, { MathPreview } from '../../components/ui/MathText';
import Modal from '../../components/ui/Modal';
import QueryError from '../../components/ui/QueryError';
import UnsavedChangesGuard from '../../components/UnsavedChangesGuard';
import { getApiErrorMessage } from '../../utils/apiError';
import { confirmDialog } from '../../utils/confirmDialog';
import { STEM_NOTEBOOK } from '../../utils/notebooks';
import { useNoteChange, useTopicNotes } from '../queries';

/** The text of a note with its line breaks and formulas. */
export function NoteText({ text }: { text: string }) {
  return (
    <div className="overflow-x-auto overflow-y-hidden break-words whitespace-pre-line">
      <MathText text={text} />
    </div>
  );
}

/** The note of the user on a topic, on the page of the topic. */
export default function TopicNote({ id, name }: { id: string; name: string }) {
  const { data, isError, error, isFetching, refetch } = useTopicNotes();
  const [editing, setEditing] = useState(false);
  const note = data?.[id] ?? '';
  return (
    <section className="space-y-3" aria-labelledby="stem-topic-note">
      <div className="flex min-h-8 items-center justify-between gap-2">
        <h2 id="stem-topic-note" className="text-xl font-semibold">
          Note
        </h2>
        {data && (
          <Button size="sm" onClick={() => setEditing(true)}>
            <Pencil className="h-4 w-4" />
            {note ? 'Edit note' : 'Add note'}
          </Button>
        )}
      </div>
      {isError && !data && <QueryError error={error} onRetry={() => void refetch()} retrying={isFetching} />}
      {note && (
        <div className="surface px-4 py-3">
          <NoteText text={note} />
        </div>
      )}
      <ReplacedTexts notebook={STEM_NOTEBOOK} target={id} />
      {editing && <NoteModal id={id} name={name} note={note} onClose={() => setEditing(false)} />}
    </section>
  );
}

function NoteModal({ id, name, note, onClose }: { id: string; name: string; note: string; onClose: () => void }) {
  // A refresh of the notes must not count as a change of the draft.
  const [first] = useState(note);
  const [text, setText] = useState(note);
  const save = useNoteChange(() => setTopicNoteFn(id, text), { showsError: true, onSuccess: onClose });
  const isDirty = text.trim() !== first;
  const close = async () => {
    if (save.isPending) return;
    if (!isDirty || (await confirmDialog('Discard your changes?', { destructive: true, confirmLabel: 'Discard' }))) onClose();
  };
  return (
    <Modal
      open
      size="lg"
      onClose={() => void close()}
      title={name}
      actions={
        <>
          <Button appearance="ghost" onClick={() => void close()}>
            Cancel
          </Button>
          <Button variant="primary" loading={save.isPending} onClick={() => save.mutate(undefined)}>
            Save
          </Button>
        </>
      }
    >
      <UnsavedChangesGuard dirty={isDirty && !save.isSuccess} />
      <Field
        label="Note"
        hint={'Write a formula in LaTeX: $\\frac{a}{b}$. Type @ or [[ to mention a topic or a page.'}
        error={save.error ? getApiErrorMessage(save.error) : undefined}
      >
        {(field) => (
          <NoteTextarea id={field} rows={12} value={text} onChange={setText} />
        )}
      </Field>
      <MathPreview text={text} />
    </Modal>
  );
}
