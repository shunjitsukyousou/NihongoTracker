import { useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FileUp } from 'lucide-react';
import {
  addQuizDeckFn,
  getQuizDeckFn,
  quizKeys,
  updateQuizDeckFn,
  type FullQuizDeck,
  type QuizDeckInput,
} from '../../api/quizApi';
import Button from '../../components/ui/Button';
import DropdownSelect from '../../components/ui/DropdownSelect';
import Field from '../../components/ui/Field';
import Modal from '../../components/ui/Modal';
import QueryError from '../../components/ui/QueryError';
import { PageLoader } from '../../components/ui/Spinner';
import UnsavedChangesGuard from '../../components/UnsavedChangesGuard';
import { getApiErrorMessage } from '../../utils/apiError';
import { confirmDialog } from '../../utils/confirmDialog';
import { plural } from '../../utils/plural';
import {
  cardsText,
  columnLabels,
  guessColumns,
  readCardFile,
  readCards,
  tableCards,
  type CardTable,
  type TableChoice,
} from '../cards';
import type { QuizChannel } from '../channels';

interface QuizDeckModalProps {
  channel: QuizChannel;
  /** The quiz to edit. Without it, the form adds a new one. */
  deckId?: string;
  onClose: () => void;
}

export default function QuizDeckModal({ channel, deckId, onClose }: QuizDeckModalProps) {
  const query = useQuery({
    queryKey: quizKeys.deck(deckId ?? ''),
    queryFn: () => getQuizDeckFn(deckId!),
    enabled: Boolean(deckId),
    // The form keeps its first values, so they must be the ones of now.
    gcTime: 0,
  });
  if (!deckId || query.data) return <DeckForm channel={channel} deck={query.data} onClose={onClose} />;
  return (
    <Modal open onClose={onClose} title="Edit quiz" size="lg">
      {query.isError ? <QueryError error={query.error} onRetry={() => void query.refetch()} /> : <PageLoader />}
    </Modal>
  );
}

type Errors = Partial<Record<'name' | 'title' | 'cards', string>>;

function DeckForm({ channel, deck, onClose }: { channel: QuizChannel; deck?: FullQuizDeck; onClose: () => void }) {
  const queryClient = useQueryClient();
  const fileRef = useRef<HTMLInputElement>(null);
  const [first] = useState(() => ({
    name: deck?.name ?? '',
    title: deck?.title ?? '',
    instructions: deck?.instructions ?? '',
    cards: deck ? cardsText(deck.cards) : '',
  }));
  const [draft, setDraft] = useState(first);
  const [errors, setErrors] = useState<Errors>({});
  /** The last file, until the owner edits its cards by hand. */
  const [source, setSource] = useState<{ table: CardTable; choice: TableChoice } | null>(null);
  const save = useMutation({
    mutationFn: (input: QuizDeckInput) => (deck ? updateQuizDeckFn(deck._id, input) : addQuizDeckFn(input)),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['quiz'] });
      onClose();
    },
  });
  const isDirty = (Object.keys(first) as (keyof typeof first)[]).some((field) => draft[field] !== first[field]);
  const change = (fields: Partial<typeof first>) => {
    setDraft({ ...draft, ...fields });
    setErrors({});
  };

  const close = async () => {
    if (save.isPending) return;
    if (!isDirty || (await confirmDialog('Discard your changes?', { destructive: true, confirmLabel: 'Discard' }))) onClose();
  };

  const chooseColumns = (table: CardTable, choice: TableChoice) => {
    setSource({ table, choice });
    change({ cards: cardsText(tableCards(table, choice).cards) });
  };

  const readFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    // The same file can be chosen again.
    event.target.value = '';
    if (!file) return;
    const text = await file.text();
    const read = readCardFile(text);
    if ('table' in read) return chooseColumns(read.table, guessColumns(read.table));
    const { cards, title, instructions } = read.deck;
    setSource(null);
    change({
      cards: cardsText(cards),
      title: draft.title || (title ?? '').slice(0, 60),
      instructions: draft.instructions || (instructions ?? ''),
    });
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (save.isPending) return;
    const { cards, badLine } = readCards(draft.cards);
    const found: Errors = {
      name: draft.name.trim() ? undefined : 'Enter a name.',
      title: draft.title.trim() ? undefined : 'Enter a title.',
      cards: badLine
        ? `Line ${badLine} needs a question and an answer.`
        : cards.length ? undefined : 'Add at least one card.',
    };
    setErrors(found);
    if (Object.values(found).some(Boolean)) return;
    save.mutate({ channel: channel.id, name: draft.name, title: draft.title, instructions: draft.instructions, cards });
  };

  return (
    <Modal
      open
      onClose={() => void close()}
      title={deck ? 'Edit quiz' : `New quiz in #${channel.name}`}
      size="lg"
      actions={
        <>
          <Button appearance="ghost" onClick={() => void close()}>
            Cancel
          </Button>
          <Button type="submit" form="quiz-deck-form" variant="primary" loading={save.isPending}>
            Save
          </Button>
        </>
      }
    >
      <UnsavedChangesGuard dirty={isDirty && !save.isSuccess} />
      <form id="quiz-deck-form" noValidate onSubmit={submit}>
        <div className="grid gap-x-4 sm:grid-cols-2">
          <Field label="Name" required error={errors.name} hint={`Starts it: !quiz ${draft.name.trim() || 'n5'}`}>
            {(id) => (
              <input
                id={id}
                className="input w-full focus:input-primary"
                autoComplete="off"
                maxLength={25}
                value={draft.name}
                onChange={(event) => change({ name: event.target.value })}
              />
            )}
          </Field>
          <Field label="Title" required error={errors.title}>
            {(id) => (
              <input
                id={id}
                className="input w-full focus:input-primary"
                autoComplete="off"
                maxLength={60}
                value={draft.title}
                onChange={(event) => change({ title: event.target.value })}
              />
            )}
          </Field>
        </div>
        <Field label="Instructions" aside="Optional">
          {(id) => (
            <input
              id={id}
              className="input w-full focus:input-primary"
              autoComplete="off"
              maxLength={600}
              placeholder="Type the reading."
              value={draft.instructions}
              onChange={(event) => change({ instructions: event.target.value })}
            />
          )}
        </Field>
        <Field
          label="Cards"
          required
          error={errors.cards}
          hint="One card on each line: question, answers, note. Put ; between answers."
        >
          {(id) => (
            <textarea
              id={id}
              className="textarea w-full font-mono focus:textarea-primary"
              rows={10}
              spellCheck={false}
              placeholder={'駅, えき, Station\n後, あと; のち, After'}
              value={draft.cards}
              onChange={(event) => {
                setSource(null);
                change({ cards: event.target.value });
              }}
            />
          )}
        </Field>
        <input
          ref={fileRef}
          type="file"
          className="hidden"
          aria-label="File with cards"
          accept=".csv,.tsv,.txt,.json"
          onChange={(event) => void readFile(event)}
        />
        <Button size="sm" className="mt-2" onClick={() => fileRef.current?.click()}>
          <FileUp className="h-4 w-4" />
          Read a CSV or Kotoba file
        </Button>
        {source && <ColumnChoice {...source} onChange={(choice) => chooseColumns(source.table, choice)} />}
        {save.error && (
          <p role="alert" className="mt-3 text-sm text-error">
            {getApiErrorMessage(save.error)}
          </p>
        )}
      </form>
    </Modal>
  );
}

interface ColumnChoiceProps {
  table: CardTable;
  choice: TableChoice;
  onChange: (choice: TableChoice) => void;
}

/** Selects the column of the file for each part of a card. */
function ColumnChoice({ table, choice, onChange }: ColumnChoiceProps) {
  const { skipped } = tableCards(table, choice);
  const columns = columnLabels(table, choice.hasNames).map((label, column) => (
    <option key={column} value={column}>
      {label}
    </option>
  ));
  return (
    <div className="mt-3">
      <div className="grid gap-x-4 sm:grid-cols-3">
        <Field label="Question">
          {(id) => (
            <DropdownSelect
              id={id}
              className="select w-full"
              value={choice.question}
              onChange={(event) => onChange({ ...choice, question: Number(event.target.value) })}
            >
              {columns}
            </DropdownSelect>
          )}
        </Field>
        <Field label="Answers">
          {(id) => (
            <DropdownSelect
              id={id}
              className="select w-full"
              value={choice.answers}
              onChange={(event) => onChange({ ...choice, answers: Number(event.target.value) })}
            >
              {columns}
            </DropdownSelect>
          )}
        </Field>
        <Field label="Note">
          {(id) => (
            <DropdownSelect
              id={id}
              className="select w-full"
              value={choice.note ?? ''}
              onChange={(event) => onChange({ ...choice, note: event.target.value ? Number(event.target.value) : null })}
            >
              <option value="">None</option>
              {columns}
            </DropdownSelect>
          )}
        </Field>
      </div>
      <label className="mt-2 flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          className="checkbox checkbox-sm"
          checked={choice.hasNames}
          onChange={(event) => onChange({ ...choice, hasNames: event.target.checked })}
        />
        The first row has the names of the columns
      </label>
      {skipped > 0 && (
        <p role="status" className="mt-2 text-sm text-warning">
          {skipped} {plural(skipped, 'row has', 'rows have')} no question or no answer, so {plural(skipped, 'it is', 'they are')} left out.
        </p>
      )}
    </div>
  );
}
