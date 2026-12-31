import { useDeferredValue, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { isAxiosError } from 'axios';
import { toast } from 'react-toastify';
import { FileUp, Paperclip, SquareStack } from 'lucide-react';
import {
  addQuizAudioFn,
  addQuizDeckFn,
  addQuizImageFn,
  getAnkiFileFn,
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
import type { DeckIndex } from '../deckTree';
import { FILE_TYPES, fileName, filesOf, forEachAtOnce, kindOfFile, type CardFile } from '../cardFiles';
import type { QuizChannel } from '../channels';
import { refreshQuizzes } from '../refresh';
import AnkiNotes from './AnkiNotes';
import CardPreview from './CardPreview';
import DeckPicker from './DeckPicker';
import { shrinkPhoto } from '../../utils/photos';
import { isLanguageChannel } from '../../utils/quizChannel';
import TopicSelectModal from '../../stem/components/TopicSelectModal';
import { useStemSkills, useStemTopics } from '../../stem/queries';

interface QuizDeckModalProps {
  channel: QuizChannel;
  /** The quiz to edit. Without it, the form adds a new one. */
  deckId?: string;
  /** The quiz that holds the new one. */
  parentId?: string;
  /** The quizzes of the channel. */
  index: DeckIndex;
  onClose: () => void;
}

export default function QuizDeckModal({ channel, deckId, parentId, index, onClose }: QuizDeckModalProps) {
  const query = useQuery({
    queryKey: quizKeys.deck(deckId ?? ''),
    queryFn: () => getQuizDeckFn(deckId!),
    enabled: Boolean(deckId),
    // The form keeps its first values, so they must be the ones of now.
    gcTime: 0,
  });
  if (!deckId || query.data) return <DeckForm channel={channel} deck={query.data} parentId={parentId} index={index} onClose={onClose} />;
  return (
    <Modal open onClose={onClose} title="Edit quiz" size="lg">
      {query.isError ? <QueryError error={query.error} onRetry={() => void query.refetch()} /> : <PageLoader />}
    </Modal>
  );
}

type Errors = Partial<Record<'name' | 'title' | 'cards' | 'files', string>>;

/** An image of a card needs less detail than a photo of a page, and a deck can have hundreds. */
const IMAGE_PIXELS = 800_000;
/** The limits of the server. */
const MAX_IMAGES = 1000;
const MAX_AUDIO_BYTES = 8 * 1024 * 1024;

const lineAt = (text: string, at: number) => text.slice(text.lastIndexOf('\n', at - 1) + 1).split('\n', 1)[0];

/** The first names of a list, because thousands can be missing. */
const someNames = (names: string[]) =>
  names.length > 3 ? `${names.slice(0, 3).join(', ')}, and ${names.length - 3} more` : names.join(', ');

type DeckFormProps = Omit<QuizDeckModalProps, 'deckId'> & { deck?: FullQuizDeck };

function DeckForm({ channel, deck, parentId, index, onClose }: DeckFormProps) {
  const queryClient = useQueryClient();
  const fileRef = useRef<HTMLInputElement>(null);
  const [first] = useState(() => ({
    name: deck?.name ?? '',
    title: deck?.title ?? '',
    instructions: deck?.instructions ?? '',
    cards: deck ? cardsText(deck.cards) : '',
    parent: (deck ? deck.parent : parentId) ?? null,
    skill: deck?.skill ?? null,
  }));
  const [draft, setDraft] = useState(first);
  /** The line of the cards with the caret. Only its formulas show, because a quiz can have thousands of cards. */
  const [line, setLine] = useState('');
  const [errors, setErrors] = useState<Errors>({});
  /** The texts that the cards share. Only a JSON file changes them. */
  const [passages, setPassages] = useState(deck?.passages);
  /** The last file, until the owner edits its cards by hand. */
  const [source, setSource] = useState<{ table: CardTable; choice: TableChoice; isAnki?: boolean } | null>(null);
  const [showsAnki, setShowsAnki] = useState(false);
  /** Whether cards came from Anki, which then has the files that are missing here. */
  const [isFromAnki, setIsFromAnki] = useState(false);
  const mediaRef = useRef<HTMLInputElement>(null);
  /** The images and the audio that the owner added, by name. */
  const [added, setAdded] = useState<ReadonlyMap<string, File>>(new Map());
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  /** What an earlier try of the save did already. The images have their addresses. */
  const sent = useRef({ deckId: deck?._id, files: new Map<File, string>(), ofAnki: new Map<string, File | null>() });
  const savedFiles = useMemo(() => {
    const gone = new Set(deck?.missingAudio);
    const sounds = filesOf(deck?.cards ?? []).filter(({ kind, name }) => kind === 'sound' && !gone.has(name));
    return new Set([...sounds.map(({ name }) => name), ...Object.keys(deck?.images ?? {})]);
  }, [deck]);

  /** Reads a file from Anki. Null when Anki does not have it, or when it is too large. */
  const readFromAnki = async (name: string) => {
    const file = await getAnkiFileFn(name).catch((error: unknown) => {
      if (isAxiosError(error) && error.response?.status === 404) return null;
      throw error;
    });
    const isFit = file && (kindOfFile(name) === 'image' || file.size <= MAX_AUDIO_BYTES);
    sent.current.ofAnki.set(name, isFit ? file : null);
    return isFit ? file : null;
  };

  const save = useMutation({
    mutationFn: async (input: Omit<QuizDeckInput, 'images'>) => {
      const wanted = filesOf(input.cards);
      const fileOf = (name: string) => added.get(name) ?? sent.current.ofAnki.get(name);
      const isWaiting = ({ name }: CardFile) => {
        const file = fileOf(name);
        return file ? !sent.current.files.has(file) : file === undefined && isFromAnki && !savedFiles.has(name);
      };
      const waiting = wanted.filter(isWaiting);
      let done = 0;
      setProgress({ done, total: waiting.length });
      const send = (kind: string, upload: (name: string, file: File) => Promise<string | null>) =>
        forEachAtOnce(waiting.filter((file) => file.kind === kind), async ({ name }) => {
          const file = fileOf(name) ?? (await readFromAnki(name));
          const url = file && (await upload(name, file));
          if (file && url) sent.current.files.set(file, url);
          done += 1;
          setProgress({ done, total: waiting.length });
        });
      await send('image', async (name, file) => {
        const small = await shrinkPhoto(file, IMAGE_PIXELS).catch(() => null);
        if (small) return addQuizImageFn(small);
        // Some of hundreds of images in Anki can have a type that a browser cannot read.
        if (added.has(name)) throw new Error(`The app cannot read ${name}. Save it as JPEG or PNG first.`);
        sent.current.ofAnki.set(name, null);
        return null;
      });
      const images: Record<string, string> = {};
      for (const { kind, name } of wanted) {
        const file = fileOf(name);
        const url = file ? sent.current.files.get(file) : deck?.images?.[name];
        if (kind === 'image' && url) images[name] = url;
      }
      // The audio needs the ID of the quiz, so the quiz comes first.
      const { deckId } = sent.current;
      const saved = await (deckId ? updateQuizDeckFn(deckId, { ...input, images }) : addQuizDeckFn({ ...input, images }));
      sent.current.deckId = saved._id;
      await send('sound', async (name, file) => {
        await addQuizAudioFn(saved._id, name, file);
        return name;
      });
      return wanted.map(({ name }) => name).filter((name) => fileOf(name) === null);
    },
    onSuccess: (lost) => {
      if (lost.length) toast.warning(`Saved, but Anki could not give ${lost.length} ${plural(lost.length, 'file', 'files')}: ${someNames(lost)}`);
      onClose();
    },
    // A save can fail after the quiz is there.
    onSettled: () => refreshQuizzes(queryClient),
  });

  // Thousands of cards take longer to read than the time between two keys.
  const cardsLater = useDeferredValue(draft.cards);
  const files = useMemo(() => {
    const wanted = filesOf(readCards(cardsLater).cards);
    const isHere = ({ name }: CardFile) => added.has(name) || savedFiles.has(name);
    const names = new Set(wanted.map(({ name }) => name));
    return {
      wanted,
      missing: wanted.filter((file) => !isHere(file)).map(({ name }) => name),
      unused: [...added.keys()].filter((name) => !names.has(name)),
    };
  }, [cardsLater, added, savedFiles]);
  const isDirty = added.size > 0 || passages !== deck?.passages || (Object.keys(first) as (keyof typeof first)[]).some((field) => draft[field] !== first[field]);
  const change = (fields: Partial<typeof first>) => {
    // The notes of Anki can take some seconds, and the owner can type in this time.
    setDraft((current) => ({ ...current, ...fields }));
    setErrors({});
  };

  const close = async () => {
    if (save.isPending) return;
    if (!isDirty || (await confirmDialog('Discard your changes?', { destructive: true, confirmLabel: 'Discard' }))) onClose();
  };

  const chooseColumns = (table: CardTable, choice: TableChoice, isAnki = false) => {
    setSource({ table, choice, isAnki });
    if (isAnki) setIsFromAnki(true);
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
    const { cards, title, instructions, passages: texts } = read.deck;
    setSource(null);
    if (texts) setPassages({ ...passages, ...texts });
    change({
      cards: cardsText(cards),
      title: draft.title || (title ?? '').slice(0, 60),
      instructions: draft.instructions || (instructions ?? ''),
    });
  };

  const addFiles = (event: ChangeEvent<HTMLInputElement>) => {
    const chosen = [...(event.target.files ?? [])];
    event.target.value = '';
    const isFit = (file: File) => kindOfFile(file.name) === 'image' || (kindOfFile(file.name) === 'sound' && file.size <= MAX_AUDIO_BYTES);
    const refused = chosen.filter((file) => !isFit(file)).map(({ name }) => name);
    setAdded(new Map([...added, ...chosen.filter(isFit).map((file) => [fileName(file.name), file] as const)]));
    setErrors({
      files: refused.length ? `Only images and audio up to 8 MB work, so these are left out: ${someNames(refused)}` : undefined,
    });
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (save.isPending) return;
    const { cards, badLine } = readCards(draft.cards);
    const noText = cards.find(({ passage }) => passage && !passages?.[passage])?.passage;
    const found: Errors = {
      name: draft.name.trim() ? undefined : 'Enter a name.',
      title: draft.title.trim() ? undefined : 'Enter a title.',
      cards: badLine
        ? `Line ${badLine} needs a question and an answer. With choices, the answer must be one of them.`
        : noText
          ? `This quiz has no text with the name ${noText}.`
          : undefined,
      files: filesOf(cards).filter(({ kind }) => kind === 'image').length > MAX_IMAGES
        ? `A quiz can have at most ${MAX_IMAGES} images.`
        : undefined,
    };
    setErrors(found);
    if (Object.values(found).some(Boolean)) return;
    // The place can be gone since the form opened.
    const parent = draft.parent && index.byId.has(draft.parent) ? draft.parent : null;
    save.mutate({ channel: channel.id, name: draft.name, title: draft.title, instructions: draft.instructions, parent, skill: draft.skill, cards, passages: passages ?? {} });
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
        {index.byId.size > (deck ? 1 : 0) && (
          <Field label="Inside" aside="Optional">
            {(id) => (
              <DeckPicker id={id} index={index} deckId={deck?._id} value={draft.parent} onChange={(parent) => change({ parent })} />
            )}
          </Field>
        )}
        {!isLanguageChannel(channel.id) && <SkillField channel={channel.id} value={draft.skill} onChange={(skill) => change({ skill })} />}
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
          error={errors.cards}
          hint={'One card on each line: question, answers, note, choices, seconds. Put ; between answers and | between choices. Write a formula in LaTeX: $\\frac{a}{b}$. A quiz that only holds others needs no cards.'}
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
              onSelect={({ currentTarget: { value, selectionStart } }) => setLine(lineAt(value, selectionStart))}
            />
          )}
        </Field>
        <CardPreview line={line} />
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
        <Button size="sm" className="mt-2 ml-2" aria-expanded={showsAnki} onClick={() => setShowsAnki(!showsAnki)}>
          <SquareStack className="h-4 w-4" />
          Read an Anki deck
        </Button>
        <input
          ref={mediaRef}
          type="file"
          multiple
          className="hidden"
          aria-label="Images and audio"
          accept={FILE_TYPES}
          onChange={addFiles}
        />
        <Button size="sm" className="mt-2 ml-2" onClick={() => mediaRef.current?.click()}>
          <Paperclip className="h-4 w-4" />
          Add images and audio
        </Button>
        {showsAnki && <AnkiNotes onRead={(table) => chooseColumns(table, { ...guessColumns(table), hasNames: true }, true)} />}
        {source && <ColumnChoice {...source} onChange={(choice) => chooseColumns(source.table, choice, source.isAnki)} />}
        <div className="mt-3 space-y-1 text-sm break-words" role="status">
          {passages && (
            <p className="text-base-content/70">
              The cards share {Object.keys(passages).length} {plural(Object.keys(passages).length, 'text', 'texts')}. The last column has the name of the text.
            </p>
          )}
          {files.missing.length > 0 && (
            <p className={isFromAnki ? 'text-base-content/70' : 'text-warning'}>
              {isFromAnki
                ? `Save also copies ${files.missing.length} ${plural(files.missing.length, 'file', 'files')} from Anki.`
                : `${files.missing.length} ${plural(files.missing.length, 'file is', 'files are')} missing: ${someNames(files.missing)}`}
            </p>
          )}
          {files.unused.length > 0 && (
            <p className="text-base-content/70">
              No card names {someNames(files.unused)}. Write the name on a card, such as [sound:eki.mp3] or [image:eki.jpg].
            </p>
          )}
          {files.wanted.some(({ kind }) => kind === 'sound') && (
            <p className="text-base-content/70">Audio stays on this computer. The sync and the backups leave it out.</p>
          )}
          {save.isPending && progress.total > 0 && (
            <p>
              {progress.done} of {progress.total} {plural(progress.total, 'file', 'files')} saved
            </p>
          )}
        </div>
        {errors.files && (
          <p role="alert" className="mt-3 text-sm text-error">
            {errors.files}
          </p>
        )}
        {save.error && (
          <p role="alert" className="mt-3 text-sm text-error">
            {getApiErrorMessage(save.error)}
          </p>
        )}
      </form>
    </Modal>
  );
}

interface SkillFieldProps {
  /** The ID of the subject. */
  channel: string;
  value: string | null;
  onChange: (skill: string | null) => void;
}

/** The STEM skill that a quiz trains. */
function SkillField({ channel, value, onChange }: SkillFieldProps) {
  const { tree } = useStemTopics();
  const { map } = useStemSkills();
  const [isOpen, setIsOpen] = useState(false);
  return (
    <Field label="Skill" aside="Optional">
      {(id) => (
        <>
          <button type="button" id={id} className="btn btn-outline w-full justify-between font-normal" onClick={() => setIsOpen(true)}>
            <span className="truncate">{(value && tree.get(value)?.name) || 'None'}</span>
          </button>
          {isOpen && (
            <TopicSelectModal
              title="Skill"
              single
              selected={value ? [value] : []}
              noneLabel="None"
              isDisabled={({ _id: topic }) => !map.get(topic) || !tree.isBelow(topic, channel)}
              onSelect={([topic]) => {
                onChange(topic ?? null);
                setIsOpen(false);
              }}
              onClose={() => setIsOpen(false)}
            />
          )}
        </>
      )}
    </Field>
  );
}

interface ColumnChoiceProps {
  table: CardTable;
  choice: TableChoice;
  /** The first row of the notes of Anki always has the names. */
  isAnki?: boolean;
  onChange: (choice: TableChoice) => void;
}

const COLUMN_PARTS = [
  ['question', 'Question'],
  ['answers', 'Answers'],
  ['note', 'Note'],
  ['image', 'Image'],
  ['audio', 'Audio'],
] as const;

/** Selects the column of the file for each part of a card. */
function ColumnChoice({ table, choice, isAnki, onChange }: ColumnChoiceProps) {
  const { skipped } = tableCards(table, choice);
  const columns = columnLabels(table, choice.hasNames).map((label, column) => (
    <option key={column} value={column}>
      {label}
    </option>
  ));
  return (
    <div className="mt-3">
      <div className="grid gap-x-4 sm:grid-cols-3">
        {COLUMN_PARTS.map(([part, label]) => (
          <Field key={part} label={label}>
            {(id) => (
              <DropdownSelect
                id={id}
                className="select w-full"
                value={choice[part] ?? ''}
                onChange={({ target: { value } }) => onChange({ ...choice, [part]: value ? Number(value) : null })}
              >
                {part !== 'question' && part !== 'answers' && <option value="">None</option>}
                {columns}
              </DropdownSelect>
            )}
          </Field>
        ))}
      </div>
      {!isAnki && (
        <label className="mt-2 flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            className="checkbox checkbox-sm"
            checked={choice.hasNames}
            onChange={(event) => onChange({ ...choice, hasNames: event.target.checked })}
          />
          The first row has the names of the columns
        </label>
      )}
      {skipped > 0 && (
        <p role="status" className="mt-2 text-sm text-warning">
          {skipped} {isAnki ? plural(skipped, 'note has', 'notes have') : plural(skipped, 'row has', 'rows have')} no question or no answer, so {plural(skipped, 'it is', 'they are')} left out.
        </p>
      )}
    </div>
  );
}
