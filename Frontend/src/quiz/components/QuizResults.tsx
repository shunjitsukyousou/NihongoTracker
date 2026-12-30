import { useState } from 'react';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Play, Trash2 } from 'lucide-react';
import { toast } from 'react-toastify';
import {
  countAsRightFn,
  deleteQuizReportFn,
  getQuizMistakesFn,
  getQuizReportsFn,
  quizKeys,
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
import type { QuizChannel } from '../channels';
import type { AnswerRule } from '../answers';
import { readMistakes } from '../generators';
import { quizLang } from '../language';
import { rightCount, totalSeconds } from '../run';
import CardContent from './CardContent';
import CardText from './CardText';

const PAGE = 20;
const PLACE = 'min-h-0 flex-1 overflow-y-auto p-4';

interface AnswerRowProps {
  answer: QuizAnswer;
  rule: AnswerRule;
  onCountAsRight: () => void;
  isSaving: boolean;
}

function AnswerRow({ answer, rule, onCountAsRight, isSaving }: AnswerRowProps) {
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
      {!answer.right && (
        <Button size="sm" appearance="ghost" disabled={isSaving} onClick={onCountAsRight}>
          Count as right
        </Button>
      )}
    </li>
  );
}

export function QuizReports({ channel }: { channel: QuizChannel }) {
  const queryClient = useQueryClient();
  const { formatRelativeDate } = useDateFormatting();
  const [limit, setLimit] = useState(PAGE);
  const query = useQuery({
    queryKey: quizKeys.reports(channel.id, limit),
    queryFn: () => getQuizReportsFn(channel.id, limit),
    placeholderData: keepPreviousData,
  });
  const remove = useMutation({
    mutationFn: deleteQuizReportFn,
    onError: (error) => toast.error(getApiErrorMessage(error)),
    onSettled: () => queryClient.invalidateQueries({ queryKey: quizKeys.results }),
  });
  const correct = useMutation({
    mutationFn: ({ id, place }: { id: string; place: number }) => countAsRightFn(id, [place]),
    onError: (error) => toast.error(getApiErrorMessage(error)),
    onSettled: () => queryClient.invalidateQueries({ queryKey: quizKeys.results }),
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
      <h2 className="text-lg font-semibold">Reports</h2>
      {!reports.length && <p className="py-8 text-center text-base-content/70">No reports yet.</p>}
      {reports.map((report, index) => {
        const right = rightCount(report.answers);
        return (
          <details key={report._id} open={index === 0} className="border-b border-base-content/10">
            <summary className="cursor-pointer py-3">
              <span className="inline-flex w-[calc(100%-1.5rem)] flex-wrap gap-x-4 align-top">
                <span className="min-w-40 flex-1 font-medium" lang={quizLang(report.title, channel.rule)}>{report.title}</span>
                <span>
                  {right} of {report.answers.length} ({Math.round((right / report.answers.length) * 100)}%)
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
                  isSaving={correct.isPending}
                  onCountAsRight={() => correct.mutate({ id: report._id, place })}
                />
              ))}
            </ul>
            <Button size="sm" appearance="ghost" className="my-2" onClick={() => void confirmRemove(report)}>
              <Trash2 className="h-4 w-4" />
              Delete report
            </Button>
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
  if (query.isPending) return <PageLoader />;
  if (query.isError) return <QueryError error={query.error} onRetry={() => void query.refetch()} />;
  const mistakes = readMistakes(query.data);
  return (
    <section className={PLACE}>
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">Most missed</h2>
        {mistakes.length > 0 && (
          <Button size="sm" variant="primary" onClick={onStart}>
            <Play className="h-4 w-4" />
            Quiz these
          </Button>
        )}
      </div>
      {mistakes.length ? (
        <p className="text-sm text-base-content/70">A card leaves this list after three right answers in a row.</p>
      ) : (
        <p className="py-8 text-center text-base-content/70">No mistakes.</p>
      )}
      <ul className="divide-y divide-base-content/10">
        {mistakes.map((card) => (
          <li key={`${card.deckId} ${card.question}`} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-3">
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
          </li>
        ))}
      </ul>
    </section>
  );
}
