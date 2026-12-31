import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { BookOpen, Check, Pause, Pencil, Play, RotateCcw, SkipForward, Square, Timer, Trash2, X } from 'lucide-react';
import Button from '../../components/ui/Button';
import SessionTarget from '../../components/target/SessionTarget';
import { BTN } from '../../components/ui/buttons';
import SmallWindowButton from '../../components/smallWindow/SmallWindowButton';
import DropdownSelect from '../../components/ui/DropdownSelect';
import { KeyLine } from '../../components/ui/KeyCaps';
import { useDateFormatting } from '../../hooks/useDateFormatting';
import { PageLoader } from '../../components/ui/Spinner';
import { useKeys } from '../../hooks/useKeys';
import useNow from '../../hooks/useNow';
import { formatSessionTime } from '../../hooks/useSessionElapsed';
import { changeStemTimer, stopSessionTimer, useProblemTimer, useSessionTimerStore } from '../../store/sessionTimer';
import StartTimerButton from '../components/StartTimerButton';
import StartTimerModal from '../components/StartTimerModal';
import { MAX_NUMBER, whole } from '../logForm';
import {
  canUndo, cutAtLastPress, isForgotten, nextNumber, problemName, readTimer, setNumber, setSection, targetSource, undoPress,
  type ProblemTimer,
} from '../problemTimer';
import { useStemResource } from '../queries';
import { confirmDiscard, pressTimer } from '../timerActions';
import LogFormScreen from './LogFormScreen';

const timeText = (ms: number) => formatSessionTime(Math.floor(ms / 1000));

/**
 * The problem timer. With `log=1`, it shows the log form of the timer. The small window opens it with
 * `start=1`, which asks for a new timer.
 */
export default function TimerScreen() {
  const [params, setParams] = useSearchParams();
  const timer = useProblemTimer();
  const ready = useSessionTimerStore((store) => store.ready);
  const isPaused = Boolean(timer && readTimer(timer, timer.startedAt).isPaused);
  const wantsLog = params.get('log') === '1' && timer !== null;

  // An open form stays while the timer runs for a moment, because the user can have changed it.
  const [isOpen, setOpen] = useState(false);
  const showsLog = wantsLog && (isOpen || isPaused);
  if (isOpen !== showsLog) setOpen(showsLog);

  // The form reads a timer that stands still.
  useEffect(() => {
    if (wantsLog && !isPaused) pressTimer('pause');
  }, [wantsLog, isPaused]);

  if (!ready || (wantsLog && !showsLog)) return <PageLoader />;
  if (wantsLog) return <LogFormScreen key={timer.startedAt} timer={timer} />;
  return (
    <div className="min-h-screen bg-base-200 pt-20">
      <div className="container mx-auto max-w-2xl px-4 py-8">
        {timer ? (
          <Run timer={timer} />
        ) : (
          <div className="surface flex flex-col items-center gap-4 px-4 py-12 text-center">
            <Timer className="h-10 w-10 text-base-content/70" aria-hidden="true" />
            <h1 className="text-lg font-semibold">No active timer</h1>
            <StartTimerButton className={BTN.primary} />
            {params.get('start') === '1' && <StartTimerModal start={{}} onClose={() => setParams({}, { replace: true })} />}
          </div>
        )}
      </div>
    </div>
  );
}

function Run({ timer }: { timer: ProblemTimer }) {
  const { formatTime } = useDateFormatting();
  const clockText = (at: number) => formatTime(new Date(at));
  const navigate = useNavigate();
  const now = useNow(true, timer);
  const view = readTimer(timer, now);
  const { isReading, isPaused, problems } = view;
  const { data: resource = null } = useStemResource(timer.resourceId ?? '', Boolean(timer.resourceId));
  const sections = resource?.sections ?? [];
  const name = problemName(timer, view.number);

  const undo = () => changeStemTimer(undoPress);
  const pause = () => pressTimer(isPaused ? 'resume' : 'pause');
  const read = () => pressTimer(isReading ? 'problem' : 'reading');
  const discard = async () => {
    if (await confirmDiscard()) stopSessionTimer();
  };
  const stop = () => {
    pressTimer('pause');
    navigate('/stem/session?log=1');
  };
  const keys = [
    { key: 'r', name: 'Right', run: () => pressTimer('right') },
    { key: 'w', name: 'Wrong', run: () => pressTimer('wrong') },
    { key: 'd', name: 'Reading', run: read },
    { key: ' ', name: 'Pause or resume', run: pause },
    { key: 's', name: 'Skip', run: () => pressTimer('skip') },
    { key: 'z', name: 'Undo', run: undo },
  ];
  useKeys(keys);

  const answers = isReading ? (
    <Button variant="primary" size="lg" block onClick={read}>
      Start problem
    </Button>
  ) : (
    <div className="grid grid-cols-2 gap-3">
      <Button variant="error" size="lg" onClick={() => pressTimer('wrong')}>
        <X className="h-5 w-5" aria-hidden="true" />
        Wrong
      </Button>
      <Button variant="success" size="lg" onClick={() => pressTimer('right')}>
        <Check className="h-5 w-5" aria-hidden="true" />
        Right
      </Button>
    </div>
  );
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-3xl font-bold">Problem timer</h1>
        <SmallWindowButton />
      </div>
      {isForgotten(view, now) && (
        <div role="alert" className="surface space-y-3 border-warning p-4">
          <p>The last press was at {clockText(view.lastPressAt)}. Did you forget the timer?</p>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="primary"
              size="sm"
              onClick={() => {
                changeStemTimer(cutAtLastPress);
                navigate('/stem/session?log=1');
              }}
            >
              End it at {clockText(view.lastPressAt)}
            </Button>
            {/* The same number again is a press, so the question goes away. */}
            <Button size="sm" onClick={() => changeStemTimer((current) => setNumber(current, view.number, Date.now()))}>
              Keep the time
            </Button>
          </div>
        </div>
      )}
      <section className="surface space-y-5 p-4 sm:p-6" aria-label="Current problem">
        {timer.title && (
          <div className="space-y-2">
            <p className="text-lg break-words">{timer.title}</p>
            {sections.length > 0 ? (
              <DropdownSelect
                aria-label="Section"
                className="w-full"
                value={view.sectionId ?? ''}
                onChange={(event) => {
                  const section = sections.find((other) => other._id === event.target.value);
                  const sectionId = section?._id ?? null;
                  changeStemTimer((current) =>
                    setSection(
                      current,
                      { sectionId, sectionName: section?.name ?? null, number: nextNumber(resource, sectionId, current) },
                      Date.now(),
                    ),
                  );
                }}
              >
                <option value="">No section</option>
                {sections.map((section) => (
                  <option key={section._id} value={section._id}>
                    {section.name}
                  </option>
                ))}
              </DropdownSelect>
            ) : (
              view.sectionName && <p className="break-words text-base-content/80">{view.sectionName}</p>
            )}
          </div>
        )}
        <div className="flex flex-col items-center gap-2 text-center">
          {isReading ? (
            <h2 className="text-2xl font-semibold">Reading</h2>
          ) : (
            <ProblemNumber key={view.number} name={name} number={view.number} canChange={timer.resourceId !== null} />
          )}
          <p className="font-mono text-6xl font-bold tabular-nums">{timeText(view.shownMs)}</p>
          <p className="text-sm text-base-content/70 tabular-nums">
            Session {timeText(view.totalMs)}
            {view.readingMs > 0 && ` · Reading ${timeText(view.readingMs)}`}
          </p>
          {isPaused && <span className="badge badge-warning">Paused</span>}
        </div>
        <SessionTarget source={targetSource(timer, view)} />
        {answers}
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Button size="sm" disabled={isReading} onClick={read}>
            <BookOpen className="h-4 w-4" />
            Reading
          </Button>
          <Button size="sm" disabled={isReading} onClick={() => pressTimer('skip')}>
            <SkipForward className="h-4 w-4" />
            Skip
          </Button>
          <Button size="sm" onClick={pause}>
            {isPaused ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
            {isPaused ? 'Resume' : 'Pause'}
          </Button>
          <Button size="sm" disabled={!canUndo(timer)} onClick={undo}>
            <RotateCcw className="h-4 w-4" />
            Undo
          </Button>
        </div>
        <Button variant="primary" appearance="outline" block onClick={stop}>
          <Square className="h-4 w-4" />
          Stop and log
        </Button>
        <div className="text-center">
          <Button variant="error" appearance="ghost" size="sm" onClick={() => void discard()}>
            <Trash2 className="h-4 w-4" />
            Discard session
          </Button>
        </div>
      </section>
      {problems.length > 0 && (
        <section className="surface p-4" aria-labelledby="timer-problems">
          <h2 id="timer-problems" className="mb-2 font-semibold">
            {problems.filter((problem) => problem.result === 'right').length} of {problems.length} right
          </h2>
          <ol className="divide-y divide-base-300/60" reversed>
            {problems
              .map((problem, index) => (
                <li key={index} className="flex items-center gap-3 py-2">
                  {problem.result === 'right' ? (
                    <Check className="h-4 w-4 shrink-0 text-success" aria-label="Right" />
                  ) : (
                    <X className="h-4 w-4 shrink-0 text-error" aria-label="Wrong" />
                  )}
                  <span className="min-w-0 flex-1 truncate">
                    {problemName(timer, problem.number)}
                    {problem.sectionId !== view.sectionId && problem.sectionName && (
                      <span className="text-sm text-base-content/70"> · {problem.sectionName}</span>
                    )}
                  </span>
                  <span className="font-mono text-sm tabular-nums">{timeText(problem.ms)}</span>
                </li>
              ))
              .reverse()}
          </ol>
        </section>
      )}
      <KeyLine keys={keys} />
    </div>
  );
}

/** The number of the problem. A press opens a field to change it. */
function ProblemNumber({ name, number, canChange }: { name: string; number: number; canChange: boolean }) {
  const [draft, setDraft] = useState<string | null>(null);
  const [wrong, setWrong] = useState(false);
  if (!canChange) return <h2 className="text-2xl font-semibold">{name}</h2>;
  if (draft === null)
    return (
      <h2 className="text-2xl font-semibold">
        <button
          type="button"
          className="inline-flex cursor-pointer items-center gap-2 rounded-field px-3 py-1 hover:bg-base-200"
          aria-label={`${name}. Change the number`}
          onClick={() => setDraft(String(number))}
        >
          {name}
          <Pencil className="h-4 w-4 text-base-content/70" aria-hidden="true" />
        </button>
      </h2>
    );
  return (
    <form
      className="flex flex-wrap items-center justify-center gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        const next = whole(draft, MAX_NUMBER);
        setWrong(!next);
        if (!next) return;
        if (next !== number) changeStemTimer((timer) => setNumber(timer, next, Date.now()));
        setDraft(null);
      }}
    >
      <input
        inputMode="numeric"
        aria-label="Exercise number"
        autoFocus
        className="input w-24 text-center focus:input-primary"
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
      />
      <Button type="submit">Set</Button>
      {wrong && (
        <p role="alert" className="w-full text-sm text-error">
          Enter a number from 1 to {MAX_NUMBER}.
        </p>
      )}
    </form>
  );
}
