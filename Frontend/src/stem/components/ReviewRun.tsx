import { useEffect, useState, type ReactNode } from 'react';
import MathText from '../../components/ui/MathText';
import { Check, Pause, Pencil, Play, RotateCcw, SkipForward, X } from 'lucide-react';
import { answerFirstFn, answerReviewFn, deleteStemAttemptFn, updateStemAttemptFn, updateStemExerciseFn } from '../../api/stemApi';
import Button from '../../components/ui/Button';
import { KeyLine } from '../../components/ui/KeyCaps';
import { useDateFormatting } from '../../hooks/useDateFormatting';
import { useKeys } from '../../hooks/useKeys';
import { checkRewards } from '../../utils/checkRewards';
import { plural } from '../../utils/plural';
import { exerciseName, secondsText, xpText } from '../labels';
import { useStemChange, useStemTopics, useTopicNotes } from '../queries';
import {
  answered, changed, conceptTopics, explained, removed, sessionXp, skipped, undone, type Answer, type ReviewRunState, type ReviewSession,
} from '../reviewSession';
import { isCard, isTried } from '../runExercise';
import { forgetReviewRun, saveReviewRun, type RunKind } from '../savedReviewRun';
import { pauseWatch, resumeWatch, setWatch, startWatch, useWatchSeconds, watchMs } from '../stopwatch';
import { WRONG_CAUSES, type AttemptResult, type StemExercise, type WrongCause } from '../types';
import { useDueReviews } from '../useDueReviews';
import CausePicker from './CausePicker';
import ExercisePhotos from './ExercisePhotos';
import ExerciseTextModal from './ExerciseTextModal';
import NextReviews from './NextReviews';
import ReviewNotes from './ReviewNotes';
import TopicChips from './TopicChips';
import WatchTime from './WatchTime';
import WeakNeeds from './WeakNeeds';

const LONG_SECONDS = 30 * 60;
const MAX_SECONDS = 24 * 60 * 60;

/** Shows the exercises one after another until all of them have an answer. */
export default function ReviewRun({ kind, start, day, onEnd }: {
  kind: RunKind;
  start: ReviewRunState;
  day: string;
  onEnd: () => void;
}) {
  const [session, setSession] = useState(start.session);
  const [watch, setClock] = useState(start.watch);
  const [noteOpen, setNoteOpen] = useState(false);
  /** The exercise whose topic notes are open. The next exercise starts with closed ones. */
  const [notesOf, setNotesOf] = useState<string | null>(null);
  /** The card whose answer shows. */
  const [turnedCard, setTurnedCard] = useState<string | null>(null);
  const { formatDateOnly } = useDateFormatting();
  const { tree } = useStemTopics();
  const { data: notes = {} } = useTopicNotes();
  const seconds = useWatchSeconds(watch);
  const exercise = session.queue[0];
  const isPaused = watch.since === null;
  const card = exercise && isCard(exercise) ? exercise : null;
  const isTurned = card?._id === turnedCard;
  /** The user can answer a card only after a look at its answer. */
  const canAnswer = !card || isTurned;
  const noted = exercise?.topics.filter((id) => notes[id]) ?? [];

  // A reload keeps an open session. Another page of the app ends it.
  useEffect(() => {
    if (session.queue.length) saveReviewRun(kind, day, { session, watch });
    else forgetReviewRun(kind);
  }, [kind, day, session, watch]);
  useEffect(() => () => forgetReviewRun(kind), [kind]);

  const next = (update: (current: ReviewSession) => ReviewSession) => {
    setSession(update);
    setClock(startWatch(Date.now()));
  };
  const save = useStemChange(
    async (answer: Omit<Answer, 'attemptId' | 'xp'>): Promise<Answer> => {
      const { exercise: of, result, seconds: time, date } = answer;
      const attempt = { result, seconds: time, date };
      const saved = await (isTried(of) || isCard(of) ? answerReviewFn(of._id, attempt) : answerFirstFn(of.where, attempt));
      return { ...answer, ...saved };
    },
    { onSuccess: (answer) => next((current) => answered(current, answer)) },
  );
  const undo = useStemChange(
    (answer: Answer) => deleteStemAttemptFn(answer.attemptId),
    {
      onSuccess: (_, answer) => {
        setSession(undone);
        // The time continues from the answer, so a wrong press loses nothing.
        setClock({ before: answer.seconds * 1000, since: Date.now() });
      },
    },
  );
  const retire = useStemChange(
    (of: StemExercise) => updateStemExerciseFn(of._id, { retired: true }),
    { onSuccess: (_, of) => next((current) => removed(current, of._id)) },
  );
  const explain = useStemChange(
    ({ attemptId, cause }: { attemptId: string; cause: WrongCause | null }) => updateStemAttemptFn(attemptId, { cause }),
    { onSuccess: (_, { attemptId, cause }) => setSession((current) => explained(current, attemptId, cause)) },
  );
  const isBusy = save.isPending || undo.isPending || retire.isPending || explain.isPending;
  const last = session.answers[session.answers.length - 1];
  // The reasons are about problems, and a card says nothing about them.
  const askWhy = last?.result === 'wrong' && !isCard(last.exercise);

  const press = {
    answer: (result: AttemptResult) => {
      if (!exercise || !canAnswer || isBusy) return;
      const time = Math.min(MAX_SECONDS, Math.round(watchMs(watch, Date.now()) / 1000));
      save.mutate({ exercise, result, seconds: time, date: new Date().toISOString() });
    },
    pause: () => setClock((current) => (current.since === null ? resumeWatch : pauseWatch)(current, Date.now())),
    turn: () => card && setTurnedCard(card._id),
    skip: () => session.queue.length > 1 && !isBusy && next(skipped),
    undo: () => last && !isBusy && undo.mutate(last),
    notes: () => exercise && setNotesOf((id) => (id === exercise._id ? null : exercise._id)),
    explain: (cause: WrongCause | null) => {
      if (askWhy && !isBusy) explain.mutate({ attemptId: last.attemptId, cause });
    },
  };
  const keys = [
    ...(exercise
      ? [
          ...(canAnswer
            ? [
                { key: 'r', name: 'Right', run: () => press.answer('right') },
                { key: 'w', name: 'Wrong', run: () => press.answer('wrong') },
              ]
            : [{ key: ' ', name: 'Show answer', run: press.turn }]),
          ...(card ? [] : [{ key: ' ', name: 'Pause or resume', run: press.pause }]),
          { key: 's', name: 'Skip', run: press.skip },
          ...(noted.length ? [{ key: 'n', name: 'Topic notes', run: press.notes }] : []),
        ]
      : []),
    { key: 'z', name: 'Undo', run: press.undo },
    ...(askWhy
      ? WRONG_CAUSES.map((cause, index) => ({
          key: String(index + 1),
          name: `Went wrong: ${cause}`,
          run: () => press.explain(cause),
        }))
      : []),
  ];
  useKeys(keys);

  // The session goes on at once after a wrong answer, so the question about it stays beside the next exercise.
  const why = askWhy && (
    <section aria-label="The last answer" className="flex flex-wrap items-center gap-x-3 gap-y-2">
      <p className="text-sm">Why did you get {exerciseName(last.exercise.where)} wrong?</p>
      <CausePicker label="Why it went wrong" value={last.cause ?? null} disabled={isBusy} onChange={press.explain} />
      {last.cause === 'concept' && exercise && <WeakNeeds topics={last.exercise.topics} />}
    </section>
  );

  if (!exercise) {
    return (
      <ReviewEnd kind={kind} answers={session.answers} isBusy={isBusy} onUndo={press.undo} onEnd={onEnd}>
        {why}
      </ReviewEnd>
    );
  }

  const { where, note } = exercise;
  const tried = isTried(exercise) ? exercise : null;
  const done = session.answers.length;
  const update = (change: Partial<StemExercise>) => setSession((current) => changed(current, exercise._id, change));
  const answers = (
    <div className="grid grid-cols-2 gap-3">
      <Button variant="error" size="lg" disabled={isBusy} onClick={() => press.answer('wrong')}>
        <X className="h-5 w-5" aria-hidden="true" />
        Wrong
      </Button>
      <Button variant="success" size="lg" disabled={isBusy} onClick={() => press.answer('right')}>
        <Check className="h-5 w-5" aria-hidden="true" />
        Right
      </Button>
    </div>
  );
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div className="flex items-center gap-2">
        <p className="mr-auto text-sm text-base-content/70 tabular-nums">
          {done + 1} of {done + session.queue.length}
        </p>
        <Button size="sm" appearance="ghost" disabled={!done || isBusy} onClick={press.undo}>
          <RotateCcw className="h-4 w-4" />
          Undo
        </Button>
        <Button size="sm" appearance="ghost" onClick={onEnd}>
          End
        </Button>
      </div>
      {why}
      <article className="surface space-y-5 p-4 sm:p-6" aria-label={kind === 'practice' ? 'Practice' : 'Review'}>
        <header className="space-y-1">
          {exercise.resourceTitle && <p className="text-lg break-words">{exercise.resourceTitle}</p>}
          {exercise.sectionName && <p className="break-words text-base-content/80">{exercise.sectionName}</p>}
          <h1 className={`font-bold break-words ${card ? 'text-xl whitespace-pre-line sm:text-2xl' : 'text-3xl'}`}>
            <MathText text={exerciseName(where)} />
          </h1>
        </header>
        <TopicChips tree={tree} topics={exercise.topics} />
        <p className="text-sm text-base-content/80">
          {tried
            ? `Tried ${tried.tries} ${plural(tried.tries, 'time', 'times')} · last: ${tried.lastResult}, ${formatDateOnly(tried.lastDate)}`
            : card ? 'New card' : 'Not tried yet'}
        </p>
        <ReviewNotes topics={noted} notes={notes} tree={tree} isOpen={notesOf === exercise._id} onToggle={press.notes} />
        {card && isTurned && (
          <section aria-label="Answer" className="surface-muted overflow-x-auto overflow-y-hidden px-4 py-3 text-lg break-words whitespace-pre-line">
            <MathText text={card.answer ?? ''} />
          </section>
        )}
        {/* An exercise exists after its first try, so only then it can get a note or a photo. */}
        {tried && !card && (
          <>
            <ExercisePhotos exercise={tried} kind="problem" title="Problem" onChanged={update} />
            <div className="flex items-start gap-2">
              <p className="min-w-0 flex-1 text-sm overflow-x-auto overflow-y-hidden break-words whitespace-pre-line"><MathText text={note || 'No note'} /></p>
              <Button size="sm" appearance="ghost" onClick={() => setNoteOpen(true)}>
                <Pencil className="h-4 w-4" />
                {note ? 'Edit note' : 'Add note'}
              </Button>
            </div>
          </>
        )}
        <div className="flex flex-col items-center gap-3">
          <WatchTime
            // The fields of one exercise must not stay for the next one.
            key={exercise._id}
            seconds={seconds}
            onSet={(time) => setClock((current) => setWatch(current, time * 1000, Date.now()))}
          />
          <Button size="sm" onClick={press.pause}>
            {isPaused ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
            {isPaused ? 'Resume' : 'Pause'}
          </Button>
          {seconds >= LONG_SECONDS && !isPaused && (
            <p role="status" className="text-center text-sm text-warning">
              Still working on it? Press the time to change it.
            </p>
          )}
        </div>
        {canAnswer ? (
          answers
        ) : (
          <Button variant="primary" size="lg" className="w-full" onClick={press.turn}>
            Show answer
          </Button>
        )}
        <div className="flex justify-center gap-2">
          <Button size="sm" appearance="ghost" disabled={session.queue.length < 2 || isBusy} onClick={press.skip}>
            <SkipForward className="h-4 w-4" />
            Skip
          </Button>
          {tried && (
            <Button size="sm" appearance="ghost" disabled={isBusy} onClick={() => retire.mutate(tried)}>
              Retire
            </Button>
          )}
        </div>
      </article>
      <KeyLine keys={keys} />
      {noteOpen && tried && (
        <ExerciseTextModal
          exercise={tried}
          field="note"
          onClose={() => setNoteOpen(false)}
          onSaved={(text) => {
            update({ note: text });
            setNoteOpen(false);
          }}
        />
      )}
    </div>
  );
}

function ReviewEnd({ kind, answers, isBusy, onUndo, onEnd, children }: {
  kind: RunKind;
  answers: Answer[];
  isBusy: boolean;
  onUndo: () => void;
  onEnd: () => void;
  children: ReactNode;
}) {
  const { query, today } = useDueReviews();
  const right = answers.filter((answer) => answer.result === 'right').length;
  const xp = sessionXp(answers);
  const time = answers.reduce((sum, answer) => sum + answer.seconds, 0);
  // A celebration between two answers would stop the session, so it waits for the end.
  useEffect(() => {
    if (answers.length) checkRewards();
  }, [answers.length]);
  return (
    <div className="surface mx-auto flex max-w-2xl flex-col items-center gap-3 px-4 py-10 text-center">
      <h1 className="text-2xl font-bold">{kind === 'practice' ? 'Practice done' : 'Reviews done'}</h1>
      {answers.length > 0 && (
        <p>
          {right} right, {answers.length - right} wrong, {secondsText(time)}
        </p>
      )}
      {xp > 0 && <p className="font-semibold tabular-nums">+{xpText(xp)}</p>}
      {children}
      <WeakNeeds canOpen topics={conceptTopics(answers)} />
      <NextReviews next={query.data?.next ?? null} today={today} />
      <div className="flex gap-2">
        {answers.length > 0 && (
          <Button disabled={isBusy} onClick={onUndo}>
            <RotateCcw className="h-4 w-4" />
            Undo
          </Button>
        )}
        <Button variant="primary" onClick={onEnd}>
          Done
        </Button>
      </div>
    </div>
  );
}
