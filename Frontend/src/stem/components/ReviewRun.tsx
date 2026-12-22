import { useEffect, useRef, useState } from 'react';
import { Check, Pause, Pencil, Play, RotateCcw, SkipForward, X } from 'lucide-react';
import { answerReviewFn, undoReviewFn, updateStemExerciseFn } from '../../api/stemApi';
import Button from '../../components/ui/Button';
import Field from '../../components/ui/Field';
import Modal from '../../components/ui/Modal';
import { useDateFormatting } from '../../hooks/useDateFormatting';
import { getApiErrorMessage } from '../../utils/apiError';
import { isMobileApp } from '../../utils/nativeRuntime';
import { plural } from '../../utils/plural';
import { exerciseName, secondsText } from '../labels';
import { useStemChange, useStemTopics } from '../queries';
import {
  answered, changed, removed, skipped, startSession, undone, type Answer, type ReviewSession,
} from '../reviewSession';
import { pauseWatch, resumeWatch, setWatch, startWatch, useWatchSeconds, watchMs } from '../stopwatch';
import type { AttemptResult, StemExercise } from '../types';
import { useDueReviews } from '../useDueReviews';
import NextReviews from './NextReviews';
import TopicChips from './TopicChips';
import WatchTime from './WatchTime';

const LONG_SECONDS = 30 * 60;
const MAX_SECONDS = 24 * 60 * 60;

/** Shows the exercises one after another until all of them have an answer. */
export default function ReviewRun({ exercises, onEnd }: { exercises: StemExercise[]; onEnd: () => void }) {
  const [session, setSession] = useState<ReviewSession>(() => startSession(exercises));
  const [watch, setClock] = useState(() => startWatch(Date.now()));
  const [noteOpen, setNoteOpen] = useState(false);
  const { formatDateOnly } = useDateFormatting();
  const { tree } = useStemTopics();
  const seconds = useWatchSeconds(watch);
  const exercise = session.queue[0];
  const isPaused = watch.since === null;

  const next = (update: (current: ReviewSession) => ReviewSession) => {
    setSession(update);
    setClock(startWatch(Date.now()));
  };
  const save = useStemChange(
    async (answer: Omit<Answer, 'attemptId'>): Promise<Answer> => {
      const { exercise: of, result, seconds: time, date } = answer;
      const name = [of.resourceTitle, of.sectionName, exerciseName(of.where)].filter(Boolean).join(' › ');
      const attemptId = await answerReviewFn({ exerciseId: of._id, attempt: { result, seconds: time, date }, name });
      return { ...answer, attemptId };
    },
    { onSuccess: (answer) => next((current) => answered(current, answer)) },
  );
  const undo = useStemChange(
    (answer: Answer) =>
      Promise.resolve(undoReviewFn({ exerciseId: answer.exercise._id, attemptId: answer.attemptId, date: answer.date })),
    {
      onSuccess: (_, answer) => {
        setSession(undone);
        // The time continues from the answer, so a wrong press loses nothing.
        setClock({ before: answer.seconds * 1000, since: Date.now() });
      },
    },
  );
  const retire = useStemChange((id: string) => updateStemExerciseFn(id, { retired: true }), {
    onSuccess: (_, id) => next((current) => removed(current, id)),
  });
  const isBusy = save.isPending || undo.isPending || retire.isPending;

  const press = {
    answer: (result: AttemptResult) => {
      if (!exercise || isBusy) return;
      const time = Math.min(MAX_SECONDS, Math.round(watchMs(watch, Date.now()) / 1000));
      save.mutate({ exercise, result, seconds: time, date: new Date().toISOString() });
    },
    pause: () => setClock((current) => (current.since === null ? resumeWatch : pauseWatch)(current, Date.now())),
    skip: () => session.queue.length > 1 && !isBusy && next(skipped),
    undo: () => session.answers.length && !isBusy && undo.mutate(session.answers[session.answers.length - 1]),
  };
  useReviewKeys(press);

  if (!exercise) return <ReviewEnd answers={session.answers} isBusy={isBusy} onUndo={press.undo} onEnd={onEnd} />;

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
        {!isMobileApp() && answers}
        <div className="flex justify-center gap-2">
          <Button size="sm" appearance="ghost" disabled={session.queue.length < 2 || isBusy} onClick={press.skip}>
            <SkipForward className="h-4 w-4" />
            Skip
          </Button>
          <Button size="sm" appearance="ghost" disabled={isBusy} onClick={() => retire.mutate(exercise._id)}>
            Retire
          </Button>
        </div>
      </article>
      {isMobileApp() ? (
        <div className="native-log-submit">
          <div className="px-4 py-3">{answers}</div>
        </div>
      ) : (
        <p className="text-center text-xs text-base-content/70">
          Keys: R right, W wrong, Space pause, S skip, Z undo
        </p>
      )}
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

/** The keys of the desktop. A key in a field or in a dialog belongs to it. */
function useReviewKeys(press: { answer: (result: AttemptResult) => void; pause: () => void; skip: () => void; undo: () => void }) {
  const latest = useRef(press);
  useEffect(() => {
    latest.current = press;
  });
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement;
      if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
      if (target.closest('input, textarea, select, [role="menu"]') || document.querySelector('dialog[open]')) return;
      const action = {
        r: () => latest.current.answer('right'),
        w: () => latest.current.answer('wrong'),
        ' ': () => latest.current.pause(),
        s: () => latest.current.skip(),
        z: () => latest.current.undo(),
      }[event.key.toLowerCase()];
      if (!action) return;
      // Space also presses the button that has the focus.
      event.preventDefault();
      action();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
}

function ReviewEnd({ answers, isBusy, onUndo, onEnd }: { answers: Answer[]; isBusy: boolean; onUndo: () => void; onEnd: () => void }) {
  const { query, today } = useDueReviews();
  const right = answers.filter((answer) => answer.result === 'right').length;
  const time = answers.reduce((sum, answer) => sum + answer.seconds, 0);
  return (
    <div className="surface mx-auto flex max-w-2xl flex-col items-center gap-3 px-4 py-10 text-center">
      <h1 className="text-2xl font-bold">Reviews done</h1>
      {answers.length > 0 && (
        <p>
          {right} right, {answers.length - right} wrong, {secondsText(time)}
        </p>
      )}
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
  const save = useStemChange(() => updateStemExerciseFn(exercise._id, { note: note.trim() }), {
    showsError: true,
    onSuccess: () => onSaved(note.trim()),
  });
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
