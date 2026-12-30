import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ankiKeys, getAnkiPlacesFn, setAnkiTargetFn, type AnkiPlaces, type AnkiTarget } from '../../api/quizApi';
import Button from '../../components/ui/Button';
import DropdownSelect from '../../components/ui/DropdownSelect';
import Field from '../../components/ui/Field';
import Modal from '../../components/ui/Modal';
import QueryError from '../../components/ui/QueryError';
import { PageLoader } from '../../components/ui/Spinner';
import { getApiErrorMessage } from '../../utils/apiError';
import { guessColumns } from '../cards';
import type { QuizChannel } from '../channels';

interface AnkiTargetModalProps {
  channel: QuizChannel;
  /** The choice of before. */
  target: AnkiTarget | null;
  onClose: () => void;
  onSaved: () => void;
}

/** Chooses where the missed cards of a channel go in Anki. */
export default function AnkiTargetModal(props: AnkiTargetModalProps) {
  // Anki can open later, and its decks change there, so ask each time.
  const places = useQuery({ queryKey: ankiKeys.places, queryFn: getAnkiPlacesFn, gcTime: 0, retry: false });
  if (places.data) return <TargetForm {...props} places={places.data} />;
  return (
    <Modal open onClose={props.onClose} title="Anki">
      {places.isError ? <QueryError error={places.error} onRetry={() => void places.refetch()} /> : <PageLoader />}
    </Modal>
  );
}

const PARTS = [
  ['question', 'Question'],
  ['answers', 'Answers'],
  ['note', 'Note'],
] as const;

type Fields = Pick<AnkiTarget, 'question' | 'answers' | 'note'>;

/** The fields for the parts of a card, by their names or their order. */
function guessFields(names: string[]): Fields {
  const cells = { line: 1, cells: names, quoted: names.map(() => false) };
  const { question, answers, note } = guessColumns({ rows: [cells], width: names.length });
  return { question: names[question] ?? '', answers: names[answers] ?? '', note: note === null ? null : (names[note] ?? null) };
}

function TargetForm({ channel, target, places, onClose, onSaved }: AnkiTargetModalProps & { places: AnkiPlaces }) {
  const queryClient = useQueryClient();
  const [deck, setDeck] = useState(() => (target && places.decks.includes(target.deck) ? target.deck : (places.decks[0] ?? '')));
  const fieldsOf = (name: string) => places.noteTypes.find((type) => type.name === name)?.fields ?? [];
  const [noteType, setNoteType] = useState(() =>
    target && fieldsOf(target.noteType).length ? target.noteType : (places.noteTypes[0]?.name ?? ''),
  );
  const names = fieldsOf(noteType);
  const [fields, setFields] = useState<Fields>(() => {
    const isKept = target?.noteType === noteType && [target.question, target.answers].every((name) => names.includes(name));
    if (!isKept) return guessFields(names);
    return { ...target, note: target.note && names.includes(target.note) ? target.note : null };
  });
  const [error, setError] = useState<string>();

  const save = useMutation({
    mutationFn: () => setAnkiTargetFn(channel.id, { deck, noteType, ...fields }),
    onSuccess: (saved) => {
      queryClient.setQueryData(ankiKeys.target(channel.id), saved);
      onSaved();
    },
    onError: (problem) => setError(getApiErrorMessage(problem)),
  });

  const submit = () => {
    const chosen = Object.values(fields).filter(Boolean);
    if (new Set(chosen).size < chosen.length) return setError('Choose another field for each part.');
    // Anki refuses a note without its first field.
    if (!chosen.includes(names[0])) return setError(`Anki needs a text in the field ${names[0]}. Choose it for a part.`);
    save.mutate();
    return undefined;
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={`Anki deck for #${channel.name}`}
      actions={
        <>
          <Button appearance="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" loading={save.isPending} onClick={submit}>
            Save
          </Button>
        </>
      }
    >
      <Field label="Deck">
        {(id) => (
          <DropdownSelect id={id} className="select w-full" value={deck} onChange={(event) => setDeck(event.target.value)}>
            {places.decks.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </DropdownSelect>
        )}
      </Field>
      <Field label="Note type">
        {(id) => (
          <DropdownSelect
            id={id}
            className="select w-full"
            value={noteType}
            onChange={({ target: { value } }) => {
              setNoteType(value);
              setFields(guessFields(fieldsOf(value)));
              setError(undefined);
            }}
          >
            {places.noteTypes.map(({ name }) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </DropdownSelect>
        )}
      </Field>
      <div className="grid gap-x-4 sm:grid-cols-3">
        {PARTS.map(([part, label]) => (
          <Field key={part} label={label}>
            {(id) => (
              <DropdownSelect
                id={id}
                className="select w-full"
                value={fields[part] ?? ''}
                onChange={({ target: { value } }) => {
                  setFields({ ...fields, [part]: value || null });
                  setError(undefined);
                }}
              >
                {part === 'note' && <option value="">Below the answers</option>}
                {names.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </DropdownSelect>
            )}
          </Field>
        ))}
      </div>
      {error && (
        <p role="alert" className="mt-3 text-sm text-error">
          {error}
        </p>
      )}
    </Modal>
  );
}
