import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Map as MapIcon, MessageCircleQuestionMark, Plus, RotateCw, SquareStack } from 'lucide-react';
import { getQuizDeckFn, type QuizReportInput } from '../../api/quizApi';
import Button from '../../components/ui/Button';
import { BTN } from '../../components/ui/buttons';
import MathText from '../../components/ui/MathText';
import UserAvatar from '../../components/UserAvatar';
import { formatSessionTime } from '../../hooks/useSessionElapsed';
import { useUserDataStore } from '../../store/userData';
import { hasMath, plainMath } from '../../utils/mathText';
import { cardsOfAnswers, forAnki } from '../ankiCards';
import type { QuizChannel } from '../channels';
import { conquestOf, counted, PASS_MARK, scoreOf, totalSeconds } from '../run';
import { splitFiles } from '../cardFiles';
import { quizLang } from '../language';
import { useAskProblem } from '../problemContext';
import type { QuizMessage } from '../store';
import { withoutBold } from '../cardText';
import { useAddToAnki } from '../useAddToAnki';
import { HELP } from '../commands';
import CardContent from './CardContent';
import CardText from './CardText';
import Choices from './Choices';
import { cardCount, type DeckIndex } from '../deckTree';
import ConquestList from './ConquestList';
import DeckBrowser from './DeckBrowser';
import LessonButton from './LessonButton';

/** A short page, so the list fits on the screen. */
const LIST_PAGE = 8;

const TONE = {
  neutral: 'border-primary',
  success: 'border-success',
  error: 'border-error',
  warning: 'border-warning',
} as const;

function Embed({ tone = 'neutral', title, lang, children }: { tone?: keyof typeof TONE; title: string; lang?: string; children?: ReactNode }) {
  return (
    <div className={`mt-1 max-w-xl border-l-4 bg-base-200 px-4 py-3 break-words ${TONE[tone]}`}>
      <p className="font-semibold" lang={lang}>{title}</p>
      {children}
    </div>
  );
}

function Fields({ fields }: { fields: [string, ReactNode][] }) {
  return (
    <dl className="mt-2 flex flex-wrap gap-x-8 gap-y-2">
      {fields.map(([label, value]) => (
        <div key={label} className="min-w-0">
          <dt className="text-xs text-base-content/70">{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

const RESULT_TITLE = { right: 'Right!', wrong: 'Wrong', timeout: "Time's up!", skipped: 'Skipped' } as const;

interface QuizMessageRowProps {
  message: QuizMessage;
  channel: QuizChannel;
  /** The quizzes of the channel. */
  index: DeckIndex;
  onSend: (text: string) => void;
  onAddDeck: () => void;
  onOpenReports: () => void;
  onOpenStats: () => void;
  onRetry: (id: string, report: QuizReportInput) => void;
  /** Reports the question of a result as wrong. */
  onProblem: (messageId: string, text: string) => void;
  /** Whether this is the question on the screen. */
  isAsked: boolean;
}

export default function QuizMessageRow(props: QuizMessageRowProps) {
  const { message } = props;
  const user = useUserDataStore((state) => state.user);
  const isUser = message.kind === 'user';
  return (
    <li className="flex gap-3 py-2">
      {isUser ? (
        <UserAvatar username={user?.username} avatar={user?.avatar} containerClassName="size-10 rounded-full" />
      ) : (
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary text-primary-content">
          <MessageCircleQuestionMark className="h-5 w-5" aria-hidden="true" />
        </span>
      )}
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-2 font-semibold">
          {isUser ? user?.username : 'Quizmaster'}
          {!isUser && <span className="badge badge-primary badge-xs">Bot</span>}
        </p>
        <Content {...props} />
      </div>
    </li>
  );
}

function Content({ message, channel, index, onSend, onAddDeck, onOpenReports, onOpenStats, onRetry, onProblem, isAsked }: QuizMessageRowProps) {
  const askProblem = useAskProblem();
  const lang = (text: string) => quizLang(text, channel.rule);
  if (message.kind === 'user') {
    return <p className="break-words" lang={lang(message.text)}>{message.text}</p>;
  }
  if (message.kind === 'note') return <p className="break-words"><MathText text={message.text} /></p>;
  if (message.kind === 'return') {
    return (
      <>
        <p className="break-words">You started this quiz from {message.name} on the map.</p>
        <Link to={message.to} className={`${BTN.action} mt-2`}>
          <MapIcon className="h-4 w-4" />
          Back to the map
        </Link>
      </>
    );
  }
  if (message.kind === 'list') {
    return (
      <Embed title={index.tops.length ? `Quizzes in #${channel.name}` : `No quizzes in #${channel.name} yet`}>
        {index.tops.length ? (
          <div className="mt-2">
            <DeckBrowser index={index} pageSize={LIST_PAGE} onStart={(names) => onSend(`!quiz ${names}`)} />
            <p className="mt-3 text-sm text-base-content/70">
              Type <code>!quiz</code> and a word to find one. Add a number for fewer questions, <code>test</code> for a
              test, or <code>conquest</code> to leave out the cards that you got right at the first try:{' '}
              <code>!quiz {index.tops[0].deck.name} test 20</code>
            </p>
          </div>
        ) : (
          <Button size="sm" variant="primary" className="mt-3" onClick={onAddDeck}>
            <Plus className="h-4 w-4" />
            Add a quiz
          </Button>
        )}
      </Embed>
    );
  }
  if (message.kind === 'conquests') {
    return (
      <Embed title={`Active conquests in #${channel.name}`}>
        <ConquestList channel={channel} index={index} isActiveOnly onStart={(names) => onSend(`!quiz ${names}`)} />
      </Embed>
    );
  }
  if (message.kind === 'help') {
    return (
      <Embed title="Commands">
        <dl className="mt-2 grid gap-x-6 gap-y-1 text-sm sm:grid-cols-[auto_1fr]">
          {HELP.map(([command, text]) => (
            <div key={command} className="contents">
              <dt><code>{command}</code></dt>
              <dd className="mb-2 text-base-content/70 sm:mb-0">{text}</dd>
            </div>
          ))}
        </dl>
      </Embed>
    );
  }
  if (message.kind === 'question') {
    // A short question is a word or a formula, and a long one is a sentence.
    const { length } = plainMath(withoutBold(splitFiles(message.question).text));
    const size = length <= 12 ? 'text-5xl' : length <= 40 ? 'text-2xl' : 'text-lg';
    return (
      <Embed title={message.title} lang={lang(message.title)}>
        <p className="text-sm text-base-content/70">
          <span lang={lang(message.instructions)}>{message.instructions}</span> {message.number} of {message.total}
        </p>
        <div className="py-3">
          <CardContent
            text={message.question}
            deckId={message.deckId}
            lang={lang(splitFiles(message.question).text)}
            className={`leading-snug whitespace-pre-wrap ${size}`}
            isAsked={isAsked}
          />
        </div>
        {message.passage && !isAsked && (
          <details className="pb-3">
            <summary className="cursor-pointer text-sm">Text</summary>
            <div className="pt-2 whitespace-pre-wrap" lang={lang(message.passage)}><CardText text={message.passage} /></div>
          </details>
        )}
        {message.options && <Choices options={message.options} langOf={lang} isAsked={isAsked} onChoose={onSend} />}
      </Embed>
    );
  }
  if (message.kind === 'result') {
    const quiz = message.showsQuiz ? index.byId.get(message.deckId)?.deck : undefined;
    return (
      <Embed
        tone={message.isReported ? 'warning' : message.outcome === 'right' || message.isCorrected ? 'success' : 'error'}
        title={message.isReported ? 'Not counted' : message.isCorrected ? 'Counted as right' : RESULT_TITLE[message.outcome]}
      >
        <Fields
          fields={[
            ['Answer', <span key="answer" className={hasMath(message.answer) ? 'text-2xl' : undefined} lang={lang(message.answer)}><CardText text={message.answer} /></span>],
            ...(message.note
              ? [['Note', <CardContent key="note" text={message.note} deckId={message.deckId} lang={lang(message.note)} className="whitespace-pre-line" />] as [string, ReactNode]]
              : []),
            ...(quiz ? ([['Quiz', <span key="quiz" lang={lang(quiz.title)}>{quiz.title}</span>]] as [string, ReactNode][]) : []),
            ['Score', `${message.right} of ${message.done}`],
          ]}
        />
        {message.outcome !== 'right' && !message.isCorrected && !message.isReported && (
          <div className="mt-2 flex flex-wrap gap-2 empty:hidden">
            <LessonButton deckId={message.deckId} />
            {index.byId.get(message.deckId)?.deck.source === 'app' && (
              <Button size="sm" appearance="ghost" onClick={() => askProblem((text) => onProblem(message.id, text))}>
                Wrong question
              </Button>
            )}
          </div>
        )}
      </Embed>
    );
  }
  const { report, state } = message;
  const { answers } = report;
  const { right, total, percent, isPassed } = scoreOf(report);
  const isTest = isPassed !== undefined;
  const conquest = conquestOf(report);
  const names = conquest ? report.decks!.flatMap((id) => index.byId.get(id)?.deck.name ?? []) : [];
  const seconds = totalSeconds(answers);
  return (
    <>
      <Embed
        tone={isPassed || conquest?.isOver ? 'success' : isTest ? 'error' : 'warning'}
        title={`${headingOf(isPassed, conquest?.isOver)}: ${report.title}`}
        lang={lang(report.title)}
      >
        <Fields
          fields={[
            ['Right', `${right} of ${total} (${percent}%)`],
            ...(isTest ? ([['Needed', `${PASS_MARK}%`]] as [string, ReactNode][]) : []),
            ...(conquest ? ([['Conquered', `${conquest.done} of ${cardCount(conquest.total)}`]] as [string, ReactNode][]) : []),
            ['Time', formatSessionTime(Math.round(seconds))],
            ['Per question', `${(seconds / answers.length).toFixed(1)} s`],
          ]}
        />
        {right < counted(answers).length && (
          <>
            <p className="mt-3 text-xs text-base-content/70">Missed</p>
            <ul>
              {counted(answers).filter((answer) => !answer.right).map((answer, index) => (
                <li key={index}>
                  <CardContent isSmall text={answer.question} deckId={answer.deckId} lang={lang(answer.question)} />: <CardText text={answer.answer} />
                  {answer.typed && <span className="text-error"> (you typed <CardText text={answer.typed} />)</span>}
                </li>
              ))}
            </ul>
          </>
        )}
      </Embed>
      {state === 'saved' && (
        <div className="mt-2 flex flex-wrap gap-2">
          <Button size="sm" onClick={onOpenReports}>
            Open reports
          </Button>
          {isTest && (
            <Button size="sm" onClick={onOpenStats}>
              All scores
            </Button>
          )}
          {conquest && !conquest.isOver && names.length === report.decks!.length && (
            <Button size="sm" onClick={() => onSend(`!quiz ${names.join('+')} conquest`)}>
              Continue the conquest
            </Button>
          )}
          <MissedToAnki channel={channel} report={report} />
        </div>
      )}
      {state === 'failed' && (
        <div className="mt-2 flex flex-wrap items-center gap-3" role="alert">
          <span className="text-sm text-error">This report is not saved.</span>
          <Button size="sm" onClick={() => onRetry(message.id, report)}>
            <RotateCw className="h-4 w-4" />
            Try again
          </Button>
        </div>
      )}
    </>
  );
}

function headingOf(isPassed?: boolean, isConquered?: boolean) {
  if (isPassed !== undefined) return isPassed ? 'Test passed' : 'Test not passed';
  if (isConquered !== undefined) return isConquered ? 'Conquered' : 'Conquest';
  return 'Report';
}

function MissedToAnki({ channel, report }: { channel: QuizChannel; report: QuizReportInput }) {
  const anki = useAddToAnki(channel);
  const missed = forAnki(report.answers.filter((answer) => !answer.right));
  if (!missed.length) return null;
  return (
    <>
      <Button size="sm" disabled={anki.isAdding} onClick={() => anki.add(() => cardsOfAnswers(missed, getQuizDeckFn))}>
        <SquareStack className="h-4 w-4" />
        Add missed to Anki
      </Button>
      {anki.dialog}
    </>
  );
}
