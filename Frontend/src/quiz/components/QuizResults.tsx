import { useState } from 'react';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Play, Settings2, SquareStack, Trash2 } from 'lucide-react';
import { toast } from 'react-toastify';
import {
  countAsRightFn,
  deleteQuizReportFn,
  getQuizDeckFn,
  getQuizMistakesFn,
  getQuizReportsFn,
  quizKeys,
  setQuizProblemFn,
  type QuizAnswer,
  type QuizReport,
} from '../../api/quizApi';
import Button from '../../components/ui/Button';
import QueryError from '../../components/ui/QueryError';
import { PageLoader } from '../../components/ui/Spinner';
import { useDateFormatting } from '../../hooks/useDateFormatting';
import { formatSessionTime } from '../../hooks/useSessionElapsed';
import { getApiErrorMessage } from '../../utils/apiError';
import { confirmDialog } from '../../utils/confirmDialog';
import { plural } from '../../utils/plural';
import { cardsOfAnswers, forAnki } from '../ankiCards';
import type { QuizChannel } from '../channels';
import type { AnswerRule } from '../answers';
import { readMistakes } from '../generators';
import type { DeckIndex } from '../deckTree';
import { quizLang } from '../language';
import { useAskProblem } from '../problemContext';
import { conquestOf, scoreOf, totalSeconds } from '../run';
import { refreshResults } from '../refresh';
import { useQuizTime } from '../../hooks/useUnloggedTime';
import { useAddToAnki } from '../useAddToAnki';
import CardContent from './CardContent';
import CardText from './CardText';
import LessonButton from './LessonButton';
import QuizTimes from './QuizTimes';
import WrongQuestions from './WrongQuestions';

const PAGE = 20;
const PLACE = 'min-h-0 flex-1 overflow-y-auto p-4';

/** Changes the deck of Anki of the channel. Before the first choice, the first card asks for it. */
function AnkiDeckButton({ anki }: { anki: ReturnType<typeof useAddToAnki> }) {
  if (!anki.target) return null;
  return (
    <Button size="sm" appearance="ghost" title="Change the Anki deck" onClick={anki.chooseDeck}>
      <Settings2 className="h-4 w-4" />
      <span className="max-w-48 truncate">Anki: {anki.target.deck}</span>
    </Button>
  );
}

interface AnswerRowProps {
  answer: QuizAnswer;
  rule: AnswerRule;
  onCountAsRight: () => void;
  isSaving: boolean;
  onAddToAnki: () => void;
  isAdding: boolean;
  /** Without a text, the answer counts again. */
  onProblem: (text: string | null) => void;
}

function AnswerRow({ answer, rule, onCountAsRight, isSaving, onAddToAnki, isAdding, onProblem }: AnswerRowProps) {
  const askProblem = useAskProblem();
  const isReported = answer.problem !== undefined;
  const missed = answer.typed ? <>You typed <CardText text={answer.typed} /></> : 'No answer';
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-1 py-2">
      <span className="min-w-24 text-xl break-words">
        <CardContent isSmall text={answer.question} deckId={answer.deckId} lang={quizLang(answer.question, rule)} />
      </span>
      <span className="min-w-32 flex-1">
        <CardText text={answer.answer} />
        {answer.note && (
          <span className="block text-sm text-base-content/70">
            <CardContent isSmall text={answer.note} deckId={answer.deckId} lang={quizLang(answer.note, rule)} className="whitespace-pre-line" />
          </span>
        )}
      </span>
      <span className={answer.right ? 'text-success' : 'text-error'}>{answer.right ? 'Right' : missed}</span>
      <span className="text-sm tabular-nums text-base-content/70">{answer.seconds.toFixed(1)} s</span>
      {isReported && <span className="badge badge-warning badge-sm">Not counted</span>}
      {answer.generated && (
        <Button size="sm" appearance="ghost" disabled={isSaving} onClick={() => (isReported ? onProblem(null) : askProblem(onProblem))}>
          {isReported ? 'Count it again' : 'Wrong question'}
        </Button>
      )}
      {!answer.right && !isReported && (
        <>
          <Button size="sm" appearance="ghost" disabled={isSaving} onClick={onCountAsRight}>
            Count as right
          </Button>
          {!answer.generated && (
            <Button size="sm" appearance="ghost" disabled={isAdding} onClick={onAddToAnki}>
              Add to Anki
            </Button>
          )}
        </>
      )}
    </li>
  );
}

export function QuizReports({ channel, index: decks }: { channel: QuizChannel; index: DeckIndex }) {
  const queryClient = useQueryClient();
  const { formatRelativeDate } = useDateFormatting();
  const [limit, setLimit] = useState(PAGE);
  const times = useQuizTime().filter((time) => time.channel === channel.id);
  const anki = useAddToAnki(channel);
  const addToAnki = (answers: QuizAnswer[]) => anki.add(() => cardsOfAnswers(answers, getQuizDeckFn));
  const query = useQuery({
    queryKey: quizKeys.reports(channel.id, limit),
    queryFn: () => getQuizReportsFn(channel.id, limit),
    placeholderData: keepPreviousData,
  });
  const remove = useMutation({
    mutationFn: deleteQuizReportFn,
    onError: (error) => toast.error(getApiErrorMessage(error)),
    onSettled: () => refreshResults(queryClient),
  });
  const correct = useMutation({
    mutationFn: ({ id, place }: { id: string; place: number }) => countAsRightFn(id, [place]),
    onError: (error) => toast.error(getApiErrorMessage(error)),
    onSettled: () => refreshResults(queryClient),
  });
  const setProblem = useMutation({
    mutationFn: ({ id, ...problem }: { id: string; place: number; text: string | null }) => setQuizProblemFn(id, problem),
    onError: (error) => toast.error(getApiErrorMessage(error)),
    onSettled: () => refreshResults(queryClient),
  });
  const confirmRemove = async (report: QuizReport) => {
    const message = `Delete this report of ${report.title}? Its answers no longer count for the mistakes.`;
    if (await confirmDialog(message, { destructive: true, confirmLabel: 'Delete' })) remove.mutate(report._id);
  };

  if (query.isPending) return <PageLoader />;
  if (query.isError) return <QueryError error={query.error} onRetry={() => void query.refetch()} />;
  const { reports, total } = query.data;
  return (
    <section className={PLACE}>
      {anki.dialog}
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">Reports</h2>
        <AnkiDeckButton anki={anki} />
      </div>
      <WrongQuestions channel={channel} index={decks} />
      {times.length > 0 && (
        <div className="my-3 grid gap-2">
          <QuizTimes times={times} />
        </div>
      )}
      {!reports.length && <p className="py-8 text-center text-base-content/70">No reports yet.</p>}
      {reports.map((report, index) => {
        const { right, total: asked, percent, isPassed } = scoreOf(report);
        const conquest = conquestOf(report);
        const missed = forAnki(report.answers.filter((answer) => !answer.right));
        return (
          <details key={report._id} open={index === 0} className="border-b border-base-content/10">
            <summary className="cursor-pointer py-3">
              <span className="inline-flex w-[calc(100%-1.5rem)] flex-wrap gap-x-4 align-top">
                <span className="min-w-40 flex-1 font-medium">
                  <span lang={quizLang(report.title, channel.rule)}>{report.title}</span>
                  {isPassed !== undefined && (
                    <span className={isPassed ? 'badge badge-success badge-sm ml-2' : 'badge badge-error badge-sm ml-2'}>
                      {isPassed ? 'Test passed' : 'Test not passed'}
                    </span>
                  )}
                  {conquest && (
                    <span className={conquest.isOver ? 'badge badge-success badge-sm ml-2' : 'badge badge-sm ml-2'}>
                      {conquest.isOver ? 'Conquered' : `Conquest, ${conquest.done} of ${conquest.total}`}
                    </span>
                  )}
                </span>
                <span>
                  {right} of {asked} ({percent}%)
                </span>
                <span className="tabular-nums">{formatSessionTime(Math.round(totalSeconds(report.answers)))}</span>
                <span className="text-base-content/70">{formatRelativeDate(report.endedAt)}</span>
              </span>
            </summary>
            <ul className="divide-y divide-base-content/10 pl-4">
              {report.answers.map((answer, place) => (
                <AnswerRow
                  key={place}
                  answer={answer}
                  rule={channel.rule}
                  isSaving={correct.isPending || setProblem.isPending}
                  onProblem={(text) => setProblem.mutate({ id: report._id, place, text })}
                  onCountAsRight={() => correct.mutate({ id: report._id, place })}
                  isAdding={anki.isAdding}
                  onAddToAnki={() => addToAnki([answer])}
                />
              ))}
            </ul>
            <div className="my-2 flex flex-wrap gap-2">
              {missed.length > 1 && (
                <Button size="sm" disabled={anki.isAdding} onClick={() => addToAnki(missed)}>
                  <SquareStack className="h-4 w-4" />
                  Add all missed to Anki
                </Button>
              )}
              <Button size="sm" appearance="ghost" onClick={() => void confirmRemove(report)}>
                <Trash2 className="h-4 w-4" />
                Delete report
              </Button>
            </div>
          </details>
        );
      })}
      {reports.length < total && (
        <div className="py-4 text-center">
          <Button size="sm" loading={query.isFetching} onClick={() => setLimit(limit + PAGE)}>
            Show more
          </Button>
        </div>
      )}
    </section>
  );
}

export function QuizMistakes({ channel, onStart }: { channel: QuizChannel; onStart: () => void }) {
  const query = useQuery({
    queryKey: quizKeys.mistakes(channel.id),
    queryFn: () => getQuizMistakesFn(channel.id),
  });
  const anki = useAddToAnki(channel);
  if (query.isPending) return <PageLoader />;
  if (query.isError) return <QueryError error={query.error} onRetry={() => void query.refetch()} />;
  const mistakes = readMistakes(query.data);
  const cards = forAnki(mistakes);
  return (
    <section className={PLACE}>
      {anki.dialog}
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="mr-auto text-lg font-semibold">Most missed</h2>
        <AnkiDeckButton anki={anki} />
        {mistakes.length > 0 && (
          <>
            {cards.length > 0 && (
              <Button size="sm" disabled={anki.isAdding} onClick={() => anki.add(() => cards)}>
                <SquareStack className="h-4 w-4" />
                Add all to Anki
              </Button>
            )}
            <Button size="sm" variant="primary" onClick={onStart}>
              <Play className="h-4 w-4" />
              Quiz these
            </Button>
          </>
        )}
      </div>
      {mistakes.length ? (
        <p className="text-sm text-base-content/70">A card leaves this list after three right answers in a row.</p>
      ) : (
        <p className="py-8 text-center text-base-content/70">No mistakes.</p>
      )}
      <ul className="divide-y divide-base-content/10">
        {mistakes.map((card) => (
          <li key={`${card.deckId} ${card.question} ${card.variant ?? ''}`} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-3">
            <span className="min-w-24 text-xl break-words">
              <CardContent isSmall text={card.question} deckId={card.deckId} lang={quizLang(card.question, channel.rule)} />
            </span>
            <span className="min-w-32 flex-1">
              <CardText text={card.answers.join(', ')} />
              <span className="block text-sm text-base-content/70">
                {card.note && <><CardContent isSmall text={card.note} deckId={card.deckId} lang={quizLang(card.note, channel.rule)} className="whitespace-pre-line" /> · </>}
                <span lang={quizLang(card.deckTitle ?? '', channel.rule)}>{card.deckTitle}</span>
              </span>
            </span>
            <span className="text-error">
              Missed {card.missed} {plural(card.missed, 'time', 'times')}
            </span>
            <LessonButton deckId={card.deckId} />
            {!card.generated && (
              <Button size="sm" appearance="ghost" disabled={anki.isAdding} onClick={() => anki.add(() => [card])}>
                Add to Anki
              </Button>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
