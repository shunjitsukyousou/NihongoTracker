import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ChevronLeft, ChevronRight, Flag } from 'lucide-react';
import { toast } from 'react-toastify';
import Button from '../../components/ui/Button';
import { KeyLine } from '../../components/ui/KeyCaps';
import { useKeys } from '../../hooks/useKeys';
import { usePageVisible } from '../../hooks/usePageVisible';
import { formatSessionTime } from '../../hooks/useSessionElapsed';
import { confirmDialog } from '../../utils/confirmDialog';
import { plural } from '../../utils/plural';
import { letterOf } from '../answers';
import { splitFiles } from '../cardFiles';
import { quizLang } from '../language';
import { answeredCount, chosenIn, deadlineOf, flaggedIn, movedTo, numberAt, shownMock, typedIn, type MockRun } from '../mock';
import { changeMock, handInMock, leaveMock } from '../mockStore';
import CardContent from './CardContent';
import Choices from './Choices';
import PassagePanel from './PassagePanel';

/** The clock turns red for the last minutes. */
const LAST_MS = 5 * 60_000;

function handIn(id: string) {
  if (!handInMock(id)) toast.info('The exam had no answers, so there is no result.');
}

function useTimeLeft(run: MockRun) {
  const [now, setNow] = useState(() => Date.now());
  const left = deadlineOf(run) - now;
  const isOver = left <= 0;
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(timer);
  }, []);
  useEffect(() => {
    if (isOver) handIn(run.id);
  }, [isOver, run.id]);
  return Math.max(0, left);
}

/** The exam that runs. The owner can go to each question and change each answer until the end. */
export default function MockQuestions({ run }: { run: MockRun }) {
  const left = useTimeLeft(run);
  const isVisible = usePageVisible();
  const fieldRef = useRef<HTMLInputElement>(null);
  const { card, typed, points, isFlagged, isSheet } = run.questions[run.at];
  const { options, passage } = card;
  const lang = (text: string) => quizLang(text, run.rule);
  const isLast = run.at === run.questions.length - 1;
  const flagged = run.questions.filter((question) => question.isFlagged).length;

  useEffect(() => {
    if (!isVisible) return undefined;
    changeMock((shown) => shownMock(shown, true, Date.now()));
    return () => changeMock((shown) => shownMock(shown, false, Date.now()));
  }, [isVisible]);

  // On a touch screen, the focus would open the keyboard over the question.
  useEffect(() => {
    if (window.matchMedia('(pointer: fine)').matches) fieldRef.current?.focus();
  }, [run.at]);

  const go = (at: number) => changeMock((shown) => movedTo(shown, at, Date.now()));
  const flag = () => changeMock(flaggedIn);
  const choose = (place: number) => options?.[place] !== undefined && changeMock((shown) => chosenIn(shown, options[place]));
  const askHandIn = async () => {
    const blank = run.questions.length - answeredCount(run);
    const parts = [blank && `${blank} ${plural(blank, 'question has', 'questions have')} no answer.`, flagged && `${flagged} ${plural(flagged, 'is', 'are')} marked.`];
    const message = ['Hand in the exam?', ...parts].filter(Boolean).join(' ');
    if (await confirmDialog(message, { confirmLabel: 'Hand in' })) handIn(run.id);
  };
  const askLeave = async () => {
    if (await confirmDialog('Discard this exam? Its answers are lost.', { destructive: true, confirmLabel: 'Discard' })) leaveMock();
  };

  const keys = [
    { key: 'arrowleft', name: 'Previous', run: () => go(run.at - 1) },
    { key: 'arrowright', name: 'Next', run: () => go(run.at + 1) },
    { key: 'f', name: 'Mark', run: flag },
    ...(options ?? []).map((_, place) => ({ key: letterOf(place).toLowerCase(), name: `Choice ${letterOf(place)}`, run: () => choose(place) })),
  ];
  useKeys(keys);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!isLast) go(run.at + 1);
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-base-content/10 px-4 py-2">
        <p className="font-semibold tabular-nums">
          {run.title && <span className="mr-3" lang={quizLang(run.title, run.rule)}>{run.title}</span>}
          {run.at + 1} of {run.questions.length}
        </p>
        <p className="text-sm text-base-content/70 tabular-nums">
          {points} points, {answeredCount(run)} answered
        </p>
        <p role="timer" aria-label="Time left" className={`ml-auto text-lg font-semibold tabular-nums ${left < LAST_MS ? 'text-error' : ''}`}>
          {formatSessionTime(Math.ceil(left / 1000))}
        </p>
        <Button size="sm" onClick={() => void askHandIn()}>
          Hand in
        </Button>
      </div>
      <div className="flex min-h-0 flex-1 flex-col lg:flex-row-reverse">
        {passage && <PassagePanel key={passage} text={passage} lang={lang(passage)} />}
        <div className="min-h-0 min-w-0 flex-1 space-y-4 overflow-y-auto p-4">
          <section aria-label="Question" className="max-w-3xl">
            <p className="text-sm text-base-content/70" lang={lang(card.instructions ?? '')}>{card.instructions}</p>
            <div className="py-3">
              {isSheet ? (
                <p className="text-xl">Question {numberAt(run, run.at)} in your copy of the paper</p>
              ) : (
                <CardContent
                  text={card.question}
                  deckId={card.deckId}
                  lang={lang(splitFiles(card.question).text)}
                  className="text-xl leading-relaxed whitespace-pre-wrap"
                  isAsked
                />
              )}
            </div>
            {options ? (
              <Choices options={isSheet ? options.map(() => '') : options} langOf={lang} isAsked chosen={options.indexOf(typed)} onChoose={(letter) => choose(letter.charCodeAt(0) - 65)} />
            ) : (
              <form onSubmit={submit}>
                <input
                  key={run.at}
                  ref={fieldRef}
                  className="input w-full max-w-md focus:input-primary"
                  aria-label="Answer"
                  autoComplete="off"
                  autoCapitalize="off"
                  autoCorrect="off"
                  spellCheck={false}
                  maxLength={600}
                  value={typed}
                  onChange={(event) => changeMock((shown) => typedIn(shown, event.target.value))}
                />
              </form>
            )}
          </section>
          <div className="flex max-w-3xl flex-wrap gap-2">
            <Button size="sm" disabled={run.at === 0} onClick={() => go(run.at - 1)}>
              <ChevronLeft className="h-4 w-4" />
              Previous
            </Button>
            <Button size="sm" variant="primary" disabled={isLast} onClick={() => go(run.at + 1)}>
              Next
              <ChevronRight className="h-4 w-4" />
            </Button>
            <Button size="sm" aria-pressed={isFlagged} onClick={flag}>
              <Flag className={isFlagged ? 'h-4 w-4 fill-current text-warning' : 'h-4 w-4'} />
              {isFlagged ? 'Marked' : 'Mark'}
            </Button>
          </div>
          <nav aria-label="Questions" className="flex max-w-3xl flex-wrap gap-1">
            {run.questions.map((question, place) => (
              <button
                key={place}
                type="button"
                aria-current={place === run.at || undefined}
                aria-label={`Question ${numberAt(run, place)}${question.typed.trim() ? ', answered' : ''}${question.isFlagged ? ', marked' : ''}`}
                className={`btn btn-sm w-11 gap-0.5 px-1 tabular-nums ${question.typed.trim() ? 'btn-primary btn-soft' : ''} ${place === run.at ? 'outline-2 outline-primary' : ''}`}
                onClick={() => go(place)}
              >
                {numberAt(run, place)}
                {question.isFlagged && <Flag className="h-3 w-3 shrink-0 fill-current text-warning" aria-hidden="true" />}
              </button>
            ))}
          </nav>
          {options && <KeyLine keys={keys} />}
          <Button size="sm" appearance="ghost" onClick={() => void askLeave()}>
            Discard the exam
          </Button>
        </div>
      </div>
    </div>
  );
}
