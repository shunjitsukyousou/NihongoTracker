import type { ReactNode } from 'react';
import { MessageCircleQuestionMark, Plus, RotateCw } from 'lucide-react';
import type { QuizDeck, QuizReportInput } from '../../api/quizApi';
import Button from '../../components/ui/Button';
import UserAvatar from '../../components/UserAvatar';
import { formatSessionTime } from '../../hooks/useSessionElapsed';
import { useUserDataStore } from '../../store/userData';
import { textLang } from '../../utils/mediaTitle';
import { plural } from '../../utils/plural';
import type { QuizChannel } from '../channels';
import { rightCount, totalSeconds } from '../run';
import { splitFiles } from '../cardFiles';
import type { QuizMessage } from '../store';
import CardContent from './CardContent';

const TONE = {
  neutral: 'border-primary',
  success: 'border-success',
  error: 'border-error',
  warning: 'border-warning',
} as const;

function Embed({ tone = 'neutral', title, children }: { tone?: keyof typeof TONE; title: string; children?: ReactNode }) {
  return (
    <div className={`mt-1 max-w-xl border-l-4 bg-base-200 px-4 py-3 break-words ${TONE[tone]}`}>
      <p className="font-semibold">{title}</p>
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

const RESULT_TITLE = { right: 'Right!', timeout: "Time's up!", skipped: 'Skipped', stopped: 'Stopped' } as const;

interface QuizMessageRowProps {
  message: QuizMessage;
  channel: QuizChannel;
  /** The quizzes of the channel. */
  decks: QuizDeck[];
  onSend: (text: string) => void;
  onAddDeck: () => void;
  onOpenReports: () => void;
  onRetry: (id: string, report: QuizReportInput) => void;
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

function Content({ message, channel, decks, onSend, onAddDeck, onOpenReports, onRetry, isAsked }: QuizMessageRowProps) {
  const lang = (text: string) => textLang(text, channel.rule === 'stem' ? null : channel.rule);
  if (message.kind === 'user') {
    return <p className="break-words" lang={lang(message.text)}>{message.text}</p>;
  }
  if (message.kind === 'note') return <p className="break-words">{message.text}</p>;
  if (message.kind === 'list') {
    return (
      <Embed title={decks.length ? `Quizzes in #${channel.name}` : `No quizzes in #${channel.name} yet`}>
        {decks.length ? (
          <>
            <ul className="mt-2 space-y-2">
              {decks.map((deck) => (
                <li key={deck._id} className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <Button size="sm" className="font-mono" onClick={() => onSend(`!quiz ${deck.name}`)}>
                    !quiz {deck.name}
                  </Button>
                  <span className="min-w-0">
                    {deck.title}
                    <span className="text-sm text-base-content/70">
                      {' '}
                      ({deck.cards} {plural(deck.cards, 'card', 'cards')})
                    </span>
                  </span>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-sm text-base-content/70">
              For fewer questions, add a number: <code>!quiz {decks[0].name} 20</code>
            </p>
          </>
        ) : (
          <Button size="sm" variant="primary" className="mt-3" onClick={onAddDeck}>
            <Plus className="h-4 w-4" />
            Add a quiz
          </Button>
        )}
      </Embed>
    );
  }
  if (message.kind === 'question') {
    // A short question is a word or a formula, and a long one is a sentence.
    const { length } = splitFiles(message.question).text;
    const size = length <= 12 ? 'text-5xl' : length <= 40 ? 'text-2xl' : 'text-lg';
    return (
      <Embed title={message.title}>
        <p className="text-sm text-base-content/70">
          {message.instructions} {message.number} of {message.total}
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
      </Embed>
    );
  }
  if (message.kind === 'result') {
    return (
      <Embed tone={message.outcome === 'right' ? 'success' : 'error'} title={RESULT_TITLE[message.outcome]}>
        <Fields
          fields={[
            ['Answer', message.answer],
            ...(message.note
              ? [['Note', <CardContent key="note" text={message.note} deckId={message.deckId} />] as [string, ReactNode]]
              : []),
            ['Score', `${message.right} of ${message.done}`],
          ]}
        />
      </Embed>
    );
  }
  const { report, state } = message;
  const { answers } = report;
  const right = rightCount(answers);
  const seconds = totalSeconds(answers);
  return (
    <>
      <Embed tone="warning" title={`Report: ${report.title}`}>
        <Fields
          fields={[
            ['Right', `${right} of ${answers.length} (${Math.round((right / answers.length) * 100)}%)`],
            ['Time', formatSessionTime(Math.round(seconds))],
            ['Per question', `${(seconds / answers.length).toFixed(1)} s`],
          ]}
        />
        {right < answers.length && (
          <>
            <p className="mt-3 text-xs text-base-content/70">Missed</p>
            <ul>
              {answers.filter((answer) => !answer.right).map((answer, index) => (
                <li key={index}>
                  <CardContent isSmall text={answer.question} deckId={answer.deckId} lang={lang(answer.question)} />: {answer.answer}
                  {answer.typed && <span className="text-error"> (you typed {answer.typed})</span>}
                </li>
              ))}
            </ul>
          </>
        )}
      </Embed>
      {state === 'saved' && (
        <Button size="sm" className="mt-2" onClick={onOpenReports}>
          Open reports
        </Button>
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
