import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Copy } from 'lucide-react';
import { toast } from 'react-toastify';
import { getQuizProblemsFn, quizKeys, setQuizProblemFn, type QuizProblem } from '../../api/quizApi';
import { ReportText } from '../../components/ProblemReport';
import Button from '../../components/ui/Button';
import Modal from '../../components/ui/Modal';
import QueryError from '../../components/ui/QueryError';
import { getApiErrorMessage } from '../../utils/apiError';
import type { QuizChannel } from '../channels';
import type { DeckIndex } from '../deckTree';
import { quizLang } from '../language';
import { problemsText } from '../problems';
import { refreshResults } from '../refresh';
import CardContent from './CardContent';
import CardText from './CardText';

/** The questions that the owner reported as wrong. Nothing shows when there are none. */
export default function WrongQuestions({ channel, index }: { channel: QuizChannel; index: DeckIndex }) {
  const queryClient = useQueryClient();
  const [isCopying, setIsCopying] = useState(false);
  const query = useQuery({ queryKey: quizKeys.problems(channel.id), queryFn: () => getQuizProblemsFn(channel.id) });
  const change = useMutation({
    mutationFn: ({ problem, isSolved }: { problem: QuizProblem; isSolved: boolean }) =>
      setQuizProblemFn(problem.report, { place: problem.place, text: isSolved ? (problem.answer.problem ?? '') : null, isSolved }),
    onError: (error) => toast.error(getApiErrorMessage(error)),
    onSettled: () => refreshResults(queryClient),
  });
  if (query.isError) return <QueryError error={query.error} onRetry={() => void query.refetch()} />;
  if (!query.data?.length) return null;
  const lang = (text: string) => quizLang(text, channel.rule);
  return (
    <section aria-label="Wrong questions" className="surface-muted my-3 px-4 py-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold">Wrong questions</h3>
        <Button size="sm" onClick={() => setIsCopying(true)}>
          <Copy className="h-4 w-4" />
          Copy all
        </Button>
      </div>
      <ul className="divide-y divide-base-content/10">
        {query.data.map((problem) => {
          const { question, answer, problem: text, deckId } = problem.answer;
          const title = index.byId.get(deckId)?.deck.title;
          return (
            <li key={`${problem.report} ${problem.place}`} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
              <div className="min-w-48 flex-1">
                {title && <p className="text-sm text-base-content/70" lang={lang(title)}>{title}</p>}
                <CardContent isSmall text={question} deckId={deckId} lang={lang(question)} />
                <p><CardText text={answer} /></p>
                {text && <p className="text-warning">{text}</p>}
              </div>
              <Button size="sm" disabled={change.isPending} onClick={() => change.mutate({ problem, isSolved: true })}>
                Solved
              </Button>
              <Button size="sm" appearance="ghost" disabled={change.isPending} onClick={() => change.mutate({ problem, isSolved: false })}>
                Count it again
              </Button>
            </li>
          );
        })}
      </ul>
      <Modal open={isCopying} onClose={() => setIsCopying(false)} title="Wrong questions" size="lg">
        {isCopying && <ReportText text={problemsText(query.data, index)} />}
      </Modal>
    </section>
  );
}
