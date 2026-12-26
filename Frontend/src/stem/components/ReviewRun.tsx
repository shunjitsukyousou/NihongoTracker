import { useEffect, useState, type ReactNode } from 'react';
import { Check, Pause, Pencil, Play, RotateCcw, SkipForward, X } from 'lucide-react';
import { answerReviewFn, deleteStemAttemptFn, updateStemAttemptFn, updateStemExerciseFn } from '../../api/stemApi';
import Button from '../../components/ui/Button';
import Field from '../../components/ui/Field';
import { KeyLine } from '../../components/ui/KeyCaps';
import Modal from '../../components/ui/Modal';
import { useDateFormatting } from '../../hooks/useDateFormatting';
import { useKeys } from '../../hooks/useKeys';
import { getApiErrorMessage } from '../../utils/apiError';
import { plural } from '../../utils/plural';
import { exerciseName, secondsText, xpText } from '../labels';
import { useStemChange, useStemTopics } from '../queries';
import {
  answered, changed, explained, removed, sessionXp, skipped, undone, type Answer, type ReviewRunState, type ReviewSession,
} from '../reviewSession';
import { forgetReviewRun, saveReviewRun } from '../savedReviewRun';
import { pauseWatch, resumeWatch, setWatch, startWatch, useWatchSeconds, watchMs } from '../stopwatch';
import { WRONG_CAUSES, type AttemptResult, type StemExercise, type WrongCause } from '../types';
import { useDueReviews } from '../useDueReviews';
import CausePicker from './CausePicker';
import NextReviews from './NextReviews';
import TopicChips from './TopicChips';
import WatchTime from './WatchTime';

const LONG_SECONDS = 30 * 60;
const MAX_SECONDS = 24 * 60 * 60;

/** Shows the exercises one after another until all of them have an answer. */
export default function ReviewRun({ start, day, onEnd }: { start: ReviewRunState; day: string; onEnd: () => void }) {
  const [session, setSession] = useState(start.session);
  const [watch, setClock] = useState(start.watch);
  const [noteOpen, setNoteOpen] = useState(false);
  const { formatDateOnly } = useDateFormatting();
  const { tree } = useStemTopics();
  const seconds = useWatchSeconds(watch);
  const exercise = session.queue[0];
  const isPaused = watch.since === null;

  // A reload keeps an open session. Another page of the app ends it.
  useEffect(() => {
    if (session.queue.length) saveReviewRun(day, { session, watch });
    else forgetReviewRun();
  }, [day, session, watch]);
  useEffect(() => forgetReviewRun, []);

  const next = (update: (current: ReviewSession) => ReviewSession) => {
    setSession(update);
    setClock(startWatch(Date.now()));
  };
  const save = useStemChange(
    async (answer: Omit<Answer, 'attemptId' | 'xp'>): Promise<Answer> => {
      const { exercise: of, result, seconds: time, date } = answer;
      const saved = await answerReviewFn(of._id, { result, seconds: time, date });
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

  const press = {
    answer: (result: AttemptResult) => {
      if (!exercise || isBusy) return;
      const time = Math.min(MAX_SECONDS, Math.round(watchMs(watch, Date.now()) / 1000));
      save.mutate({ exercise, result, seconds: time, date: new Date().toISOString() });
    },
    pause: () => setClock((current) => (current.since === null ? resumeWatch : pauseWatch)(current, Date.now())),
    skip: () => session.queue.length > 1 && !isBusy && next(skipped),
    undo: () => last && !isBusy && undo.mutate(last),
    explain: (cause: WrongCause | null) => {
      if (last?.result === 'wrong' && !isBusy) explain.mutate({ attemptId: last.attemptId, cause });
    },
  };
  const keys = [
    ...(exercise
      ? [
          { key: 'r', name: 'Right', run: () => press.answer('right') },
          { key: 'w', name: 'Wrong', run: () => press.answer('wrong') },
          { key: ' ', name: 'Pause or resume', run: press.pause },
          { key: 's', name: 'Skip', run: press.skip },
        ]
      : []),
    { key: 'z', name: 'Undo', run: press.undo },
    ...(last?.result === 'wrong'
      ? WRONG_CAUSES.map((cause, index) => ({
          key: String(index + 1),
          name: `Went wrong: ${cause}`,
          run: () => press.explain(cause),
        }))
      : []),
  ];
  useKeys(keys);

  // The session goes on at once after a wrong answer, so the question about it stays beside the next exercise.
  const why = last?.result === 'wrong' && (
    <section aria-label="The last answer" className="flex flex-wrap items-center gap-x-3 gap-y-2">
      <p className="text-sm">Why did you get {exerciseName(last.exercise.where)} wrong?</p>
      <CausePicker label="Why it went wrong" value={last.cause ?? null} disabled={isBusy} onChange={press.explain} />
    </section>
  );

  if (!exercise) {
    return (
      <ReviewEnd answers={session.answers} isBusy={isBusy} onUndo={press.undo} onEnd={onEnd}>
        {why}
      </ReviewEnd>
    );
  }

  const { where, tries, lastResult, lastDate, note } = exercise;
  const done = session.answers.length;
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
      <article className="surface space-y-5 p-4 sm:p-6" aria-label="Review">
        <header className="space-y-1">
          {exercise.resourceTitle && <p className="text-lg break-words">{exercise.resourceTitle}</p>}
          {exercise.sectionName && <p className="break-words text-base-content/80">{exercise.sectionName}</p>}
          <h1 className="text-3xl font-bold break-words">{exerciseName(where)}</h1>
        </header>
        <TopicChips tree={tree} topics={exercise.topics} />
        <p className="text-sm text-base-content/80">
          Tried {tries} {plural(tries, 'time', 'times')} · last: {lastResult}, {formatDateOnly(lastDate)}
        </p>
        <div className="flex items-start gap-2">
          <p className="min-w-0 flex-1 text-sm break-words whitespace-pre-line">{note || 'No note'}</p>
          <Button size="sm" appearance="ghost" onClick={() => setNoteOpen(true)}>
            <Pencil className="h-4 w-4" />
            {note ? 'Edit note' : 'Add note'}
          </Button>
        </div>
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
        {answers}
        <div className="flex justify-center gap-2">
          <Button size="sm" appearance="ghost" disabled={session.queue.length < 2 || isBusy} onClick={press.skip}>
            <SkipForward className="h-4 w-4" />
            Skip
          </Button>
          <Button size="sm" appearance="ghost" disabled={isBusy} onClick={() => retire.mutate(exercise)}>
            Retire
          </Button>
        </div>
      </article>
      <KeyLine keys={keys} />
      {noteOpen && (
        <NoteModal
          exercise={exercise}
          onClose={() => setNoteOpen(false)}
          onSaved={(text) => {
            setSession((current) => changed(current, exercise._id, { note: text }));
            setNoteOpen(false);
          }}
        />
      )}
    </div>
  );
}

function ReviewEnd({ answers, isBusy, onUndo, onEnd, children }: {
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
  return (
    <div className="surface mx-auto flex max-w-2xl flex-col items-center gap-3 px-4 py-10 text-center">
      <h1 className="text-2xl font-bold">Reviews done</h1>
      {answers.length > 0 && (
        <p>
          {right} right, {answers.length - right} wrong, {secondsText(time)}
        </p>
      )}
      {xp > 0 && <p className="font-semibold tabular-nums">+{xpText(xp)}</p>}
      {children}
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

function NoteModal({ exercise, onClose, onSaved }: { exercise: StemExercise; onClose: () => void; onSaved: (note: string) => void }) {
  const [note, setNote] = useState(exercise.note);
  const save = useStemChange(
    () => updateStemExerciseFn(exercise._id, { note: note.trim() }),
    { showsError: true, onSuccess: () => onSaved(note.trim()) },
  );
  return (
    <Modal
      open
      onClose={onClose}
      title={exerciseName(exercise.where)}
      actions={
        <>
          <Button appearance="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" loading={save.isPending} onClick={() => save.mutate(undefined)}>
            Save
          </Button>
        </>
      }
    >
      <Field label="Note" error={save.error ? getApiErrorMessage(save.error) : undefined}>
        {(id) => (
          <textarea
            id={id}
            rows={3}
            className="textarea w-full focus:textarea-primary"
            value={note}
            onChange={(event) => setNote(event.target.value)}
          />
        )}
      </Field>
    </Modal>
  );
}
