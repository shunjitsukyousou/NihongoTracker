import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { ankiKeys, getAnkiPlacesFn, getAnkiTablesFn, type AnkiTable } from '../../api/quizApi';
import DropdownSelect from '../../components/ui/DropdownSelect';
import Field from '../../components/ui/Field';
import QueryError from '../../components/ui/QueryError';
import Spinner from '../../components/ui/Spinner';
import { tableOfNotes } from '../ankiCards';
import type { CardTable } from '../cards';

/** Reads the notes of a deck of Anki. A deck can have notes of more than one type, with other fields. */
export default function AnkiNotes({ onRead }: { onRead: (table: CardTable) => void }) {
  const places = useQuery({ queryKey: ankiKeys.places, queryFn: getAnkiPlacesFn, gcTime: 0, retry: false });
  const [deck, setDeck] = useState('');
  const [noteType, setNoteType] = useState('');
  const show = (table: AnkiTable | undefined) => {
    setNoteType(table?.noteType ?? '');
    if (table) onRead(tableOfNotes(table));
  };
  const notes = useMutation({ mutationFn: getAnkiTablesFn, onSuccess: ([largest]) => show(largest) });
  const read = (name: string) => {
    setDeck(name);
    if (name) notes.mutate(name);
    else notes.reset();
  };

  if (places.isError) return <QueryError error={places.error} onRetry={() => void places.refetch()} />;
  if (places.isPending) return <Spinner />;
  return (
    <div className="mt-3">
      <div className="grid gap-x-4 sm:grid-cols-2">
        <Field label="Anki deck">
          {(id) => (
            <DropdownSelect id={id} className="select w-full" value={deck} onChange={(event) => read(event.target.value)}>
              <option value="">Choose a deck</option>
              {places.data.decks.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </DropdownSelect>
          )}
        </Field>
        {notes.data && notes.data.length > 1 && (
          <Field label="Note type">
            {(id) => (
              <DropdownSelect
                id={id}
                className="select w-full"
                value={noteType}
                onChange={(event) => show(notes.data.find((table) => table.noteType === event.target.value))}
              >
                {notes.data.map(({ noteType: name, rows }) => (
                  <option key={name} value={name}>
                    {`${name} (${rows.length})`}
                  </option>
                ))}
              </DropdownSelect>
            )}
          </Field>
        )}
      </div>
      {notes.isPending && <Spinner />}
      {notes.isError && <QueryError error={notes.error} onRetry={() => read(deck)} />}
      {notes.data?.length === 0 && <p className="text-sm text-base-content/70">This deck has no cards.</p>}
    </div>
  );
}
