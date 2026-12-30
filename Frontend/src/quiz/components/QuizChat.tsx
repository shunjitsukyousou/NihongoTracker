import { useEffect, useLayoutEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { SendHorizontal } from 'lucide-react';
import Button from '../../components/ui/Button';
import { plainMath } from '../../utils/mathText';
import type { QuizChannel } from '../channels';
import { withoutBold } from '../cardText';
import { fileUrl, splitFiles } from '../cardFiles';
import { currentCard, limitMs, QUESTION_MS, questionMs, type QuizRun } from '../run';
import type { QuizMessage } from '../store';
import type { useQuizChat } from '../useQuizChat';
import { completed, suggestDecks, type DeckIndex } from '../deckTree';
import { useSuggestions } from '../useSuggestions';
import DeckSuggestions from './DeckSuggestions';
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
  const next = run?.cards[run.answers.length + 1];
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
  const last = messages[messages.length - 1];
  const answers = run?.answers ?? (last?.kind === 'report' ? last.report.answers : []);
  const answer = answers[answers.length - 1];
  if (run && currentCard(run)?.options) {
    return run.tries ? 'That is no choice. Type its letter, or s to skip.' : 'Type the letter of a choice, s to skip, or stop to end the quiz.';
  }
  if (run?.tries) return 'Not that one. Try again, or type s to skip.';
  if (answer && !answer.right && answer.generated) return 'Type !again for one more problem of this kind, or !right after a typo.';
  if (answer && !answer.right && answer.tries) return 'Only a typo? Type !right to count the last missed one as right.';
  return run ? 'Type s to skip, or stop to end the quiz.' : 'Type !quiz for the list of quizzes.';
}

interface QuizChatProps {
  channel: QuizChannel;
  index: DeckIndex;
  chat: ReturnType<typeof useQuizChat>;
  onAddDeck: () => void;
  onOpenReports: () => void;
}

export default function QuizChat({ channel, index, chat, onAddDeck, onOpenReports }: QuizChatProps) {
  const { messages, run, isLoading, send, retry } = chat;
  const [text, setText] = useState('');
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const shown = messages.length ? messages : [FIRST];
  const isWrong = Boolean(run?.tries);
  const asked = run ? [...shown].reverse().find(({ kind }) => kind === 'question')?.id : undefined;
  useNextFiles(run);
  const suggestions = useMemo(() => (run ? [] : suggestDecks(index, text)), [run, index, text]);
  const list = useSuggestions(suggestions, (node) => {
    setText(completed(text, node));
    inputRef.current?.focus();
  });

  useLayoutEffect(() => {
    if (listRef.current) listRef.current.scrollTop = listRef.current.scrollHeight;
  }, [messages, channel.id]);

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
      <div ref={listRef} className="min-h-0 flex-1 overflow-y-auto px-4 py-2">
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
              onRetry={(id, report) => void retry(id, report)}
              isAsked={message.id === asked}
            />
          ))}
        </ul>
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
      <p id="quiz-hint" className={`px-4 pt-1 pb-3 text-sm ${isWrong ? 'text-error' : 'text-base-content/70'}`}>
        {hintOf(run, messages)}
      </p>
    </>
  );
}
