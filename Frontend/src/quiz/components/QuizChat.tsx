import { useEffect, useLayoutEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Play, SendHorizontal } from 'lucide-react';
import Button from '../../components/ui/Button';
import { plainMath } from '../../utils/mathText';
import type { QuizChannel } from '../channels';
import { withoutBold } from '../cardText';
import { fileUrl, splitFiles } from '../cardFiles';
import { currentCard, limitMs, QUESTION_MS, questionMs, type QuizRun } from '../run';
import { setRunVisible, type QuizMessage } from '../store';
import type { useQuizChat } from '../useQuizChat';
import { completed, suggestDecks, type DeckIndex } from '../deckTree';
import { setHardcore, useHardcore } from '../hardcore';
import { setTimeLimit, useTimeLimit } from '../timeLimit';
import { useSuggestions } from '../useSuggestions';
import { quizLang } from '../language';
import DeckSuggestions from './DeckSuggestions';
import PassagePanel from './PassagePanel';
import QuizMessageRow from './QuizMessageRow';

/** The time that is left for the question. */
function TimeBar({ run }: { run: QuizRun | null }) {
  const [now, setNow] = useState(() => Date.now());
  const isTiming = run !== null && run.since !== null;
  useEffect(() => {
    if (!isTiming) return undefined;
    const timer = window.setInterval(() => setNow(Date.now()), 100);
    return () => window.clearInterval(timer);
  }, [isTiming]);
  const limit = run ? limitMs(run) : QUESTION_MS;
  // The place stays, so the chat does not move.
  if (!Number.isFinite(limit)) return <div className="h-1" />;
  return (
    <progress
      className="progress progress-primary block h-1 rounded-none"
      aria-label="Time left"
      max={limit}
      value={run ? limit - questionMs(run, now) : limit}
    />
  );
}

/** Loads the files of the next question, because it comes without a pause. */
function useNextFiles(run: QuizRun | null) {
  const next = run?.isStopping ? undefined : run?.cards[run.answers.length + 1];
  useEffect(() => {
    if (!next) return;
    for (const { kind, name } of splitFiles(next.question).files) {
      const file = kind === 'image' ? new Image() : new Audio();
      if (file instanceof HTMLAudioElement) file.preload = 'auto';
      file.src = fileUrl(next.deckId, name);
    }
  }, [next]);
}

/** An empty chat starts with the list of quizzes. */
const FIRST: QuizMessage = { id: 'list', kind: 'list' };

/** What a screen reader says after an answer. */
function resultText(messages: QuizMessage[]) {
  const result = [...messages].reverse().find(({ kind }) => kind === 'result');
  if (result?.kind !== 'result') return '';
  return `${result.outcome === 'right' ? 'Right' : 'Missed'}: ${plainMath(withoutBold(result.answer))}. ${result.right} of ${result.done}`;
}

function hintOf(run: QuizRun | null, messages: QuizMessage[]) {
  const last = [...messages].reverse().find(({ kind }) => kind !== 'return');
  const answers = run?.answers ?? (last?.kind === 'report' ? last.report.answers : []);
  const answer = answers[answers.length - 1];
  if (run?.since === null) return 'The quiz is paused.';
  if (run?.isStopping && !run.typed) return 'The quiz ends after this question. Answer it, or type s to skip.';
  if (run && currentCard(run)?.options) {
    return run.typed ? 'That is no choice. Type its letter, or s to skip.' : 'Type the letter of a choice, s to skip, or stop to end the quiz.';
  }
  if (run?.tries) return 'Not that one. Try again, or type s to skip.';
  // A test and a conquest ask no more than their own questions.
  const canAskMore = !run?.mode || run.mode === 'practice';
  if (run && answer && !answer.right && answer.generated && canAskMore) return 'Type !again for one more problem of this kind, or !right after a typo.';
  if (answer && !answer.right && answer.tries) return 'Only a typo? Type !right to count the last missed one as right.';
  if (run?.mode === 'learn') return 'Each new quiz needs 3 right answers in a row. Type s to skip, or stop to end it.';
  if (run?.mode === 'review') return 'A missed quiz comes again until it is right 3 times in a row. Type s to skip, or stop to end the review.';
  if (run?.mode === 'conquest') return 'A right answer at the first try takes the card out. Type s to skip, or stop to end it.';
  if (run?.mode === 'test') return 'This is a test: one try for each question. Type s to skip, or stop to end it.';
  if (run?.isHardcore) return 'Hardcore: one try for each question. Type s to skip, or stop to end the quiz.';
  // A test can start again only after a day.
  if (!run && last?.kind === 'report' && last.report.kind !== 'test') return 'Type !again for the same quiz again, or !quiz for the list.';
  return run ? 'Type s to skip, or stop to end the quiz.' : 'Type !quiz for the list of quizzes, or !help for all commands.';
}

function Switch({ label, isOn, onChange }: { label: string; isOn: boolean; onChange: (isOn: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-center gap-2 text-sm">
      <input
        type="checkbox"
        className="toggle toggle-sm checked:toggle-primary"
        checked={isOn}
        // The focus stays in the field of the answer.
        onMouseDown={(event) => event.preventDefault()}
        onChange={(event) => onChange(event.target.checked)}
      />
      {label}
    </label>
  );
}

interface QuizChatProps {
  channel: QuizChannel;
  index: DeckIndex;
  chat: ReturnType<typeof useQuizChat>;
  onAddDeck: () => void;
  onOpenReports: () => void;
  onOpenStats: () => void;
}

export default function QuizChat({ channel, index, chat, onAddDeck, onOpenReports, onOpenStats }: QuizChatProps) {
  const { messages, run, isLoading, send, reportProblem, retry } = chat;
  const hasLimit = useTimeLimit((state) => state.hasLimit);
  const isHardcoreNext = useHardcore((state) => state.isHardcore);
  const [text, setText] = useState('');
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const shown = messages.length ? messages : [FIRST];
  // A break pauses the quiz while the chat still shows.
  const isPaused = run !== null && run.since === null;
  const card = run ? currentCard(run) : undefined;
  const isWrong = Boolean(run?.tries) || Boolean(card?.options && run?.typed);
  const passage = card?.passage;
  const asked = run ? [...shown].reverse().find(({ kind }) => kind === 'question')?.id : undefined;
  useNextFiles(run);
  const suggestions = useMemo(() => (run ? [] : suggestDecks(index, text)), [run, index, text]);
  const list = useSuggestions(suggestions, (node) => {
    setText(completed(text, node));
    inputRef.current?.focus();
  });

  useLayoutEffect(() => {
    if (listRef.current) listRef.current.scrollTop = listRef.current.scrollHeight;
  }, [messages, channel.id, passage]);

  // On a touch screen, the focus would open the keyboard over the list.
  useEffect(() => {
    if (window.matchMedia('(pointer: fine)').matches) inputRef.current?.focus();
  }, [channel.id]);

  const sendText = (message: string) => {
    send(message);
    inputRef.current?.focus();
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!text.trim()) return;
    sendText(text);
    setText('');
  };

  return (
    <>
      <div className="flex min-h-0 flex-1 flex-col lg:flex-row-reverse">
        {passage && <PassagePanel key={passage} text={passage} lang={quizLang(passage, channel.rule)} />}
        <div ref={listRef} className="min-h-0 min-w-0 flex-1 overflow-y-auto px-4 py-2">
          <ul aria-label="Messages">
            {shown.map((message) => (
              <QuizMessageRow
                key={message.id}
                message={message}
                channel={channel}
                index={index}
                onSend={sendText}
                onAddDeck={onAddDeck}
                onOpenReports={onOpenReports}
                onOpenStats={onOpenStats}
                onRetry={(id, report) => void retry(id, report)}
                onProblem={reportProblem}
                isAsked={message.id === asked}
              />
            ))}
          </ul>
        </div>
      </div>
      <p className="sr-only" aria-live="polite" aria-atomic="true">{resultText(messages)}</p>
      <TimeBar run={run} />
      <form onSubmit={submit} className="relative flex gap-2 px-4 pt-3">
        <DeckSuggestions id="quiz-suggestions" list={list} className="absolute inset-x-4 bottom-full z-10 mb-2" />
        <input
          ref={inputRef}
          className="input min-w-0 flex-1 focus:input-primary"
          aria-label={`Message #${channel.name}`}
          aria-describedby="quiz-hint"
          aria-autocomplete="list"
          aria-controls="quiz-suggestions"
          aria-activedescendant={list.active >= 0 ? `quiz-suggestions-${list.active}` : undefined}
          placeholder={`Message #${channel.name}`}
          autoComplete="off"
          maxLength={600}
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          value={text}
          onChange={(event) => {
            setText(event.target.value);
            list.reset();
          }}
          onKeyDown={(event) => {
            if (list.onKeyDown(event)) return;
            // This Enter only confirms the text of a Japanese or Chinese input method.
            if (event.key === 'Enter' && event.nativeEvent.isComposing) event.preventDefault();
          }}
        />
        <Button type="submit" variant="primary" shape="square" aria-label="Send" loading={isLoading} loadingText={null}>
          <SendHorizontal className="h-5 w-5" />
        </Button>
      </form>
      <div className="flex flex-col gap-x-3 gap-y-2 px-4 pt-1 pb-3 sm:flex-row sm:items-center">
        <p id="quiz-hint" className={`text-sm ${isWrong ? 'text-error' : 'text-base-content/70'}`}>
          {hintOf(run, messages)}
        </p>
        {isPaused && (
          <Button size="sm" className="self-start" onClick={() => setRunVisible(true)}>
            <Play className="h-4 w-4" />
            Continue
          </Button>
        )}
        {run?.mode !== 'test' && (
          <div className="flex shrink-0 gap-4 sm:ml-auto">
            <Switch label="Hardcore" isOn={run ? Boolean(run.isHardcore) : isHardcoreNext} onChange={setHardcore} />
            <Switch label="Time limit" isOn={hasLimit} onChange={setTimeLimit} />
          </div>
        )}
      </div>
    </>
  );
}
