import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarDays, Play, RotateCw } from 'lucide-react';
import { Link } from 'react-router-dom';
import { toast } from 'react-toastify';
import { addQuizReportFn, getMockExamsFn, quizKeys, type QuizReport } from '../../api/quizApi';
import Button from '../../components/ui/Button';
import QueryError from '../../components/ui/QueryError';
import { PageLoader } from '../../components/ui/Spinner';
import { useDateFormatting } from '../../hooks/useDateFormatting';
import { formatSessionTime } from '../../hooks/useSessionElapsed';
import { getApiErrorMessage } from '../../utils/apiError';
import { newOperationId } from '../../utils/operationId';
import type { QuizChannel } from '../channels';
import type { DeckIndex } from '../deckTree';
import { mockScore, startMock } from '../mock';
import { examOf, makePaper } from '../mockPaper';
import { beginMock, mockSaved, useMockStore } from '../mockStore';
import { refreshResults } from '../refresh';
import { useExamPlan } from '../useExamPlan';
import MockQuestions from './MockQuestions';
import MockResult from './MockResult';
import PlanCard from './PlanCard';
import PlanModal from './PlanModal';

interface MockExamProps {
  channel: QuizChannel;
  index: DeckIndex;
  /** Starts a quiz by its name. */
  onPractice: (name: string) => void;
}

/** The mock exams of a channel: the one that runs, a result, or the list with a button for a new one. */
export default function MockExam({ channel, index, onPractice }: MockExamProps) {
  const queryClient = useQueryClient();
  const { run, handedIn } = useMockStore();
  const { isActive } = useExamPlan();
  const [isPlanning, setIsPlanning] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const query = useQuery({ queryKey: quizKeys.mocks(channel.id), queryFn: () => getMockExamsFn(channel.id) });
  const save = useMutation({
    mutationFn: ({ id, report }: NonNullable<typeof handedIn>) => addQuizReportFn(report, id),
    onSuccess: async (report) => {
      await refreshResults(queryClient);
      mockSaved();
      if (report.channel === channel.id) setOpenId(report._id);
    },
    onError: (error) => toast.error(getApiErrorMessage(error)),
  });
  const { mutate } = save;
  useEffect(() => {
    if (handedIn) mutate(handedIn);
  }, [handedIn, mutate]);

  if (handedIn) {
    return save.isError ? (
      <div className="flex flex-wrap items-center gap-3 p-4" role="alert">
        <span className="text-error">This exam is not saved.</span>
        <Button size="sm" onClick={() => mutate(handedIn)}>
          <RotateCw className="h-4 w-4" />
          Try again
        </Button>
      </div>
    ) : (
      <PageLoader />
    );
  }
  if (run?.channel === channel.id) return <MockQuestions run={run} />;
  if (query.isPending) return <PageLoader />;
  if (query.isError) return <QueryError error={query.error} onRetry={() => void query.refetch()} />;
  const opened = query.data.find(({ _id }) => _id === openId);
  if (opened) return <MockResult report={opened} channel={channel} index={index} onPractice={onPractice} onBack={() => setOpenId(null)} />;

  const { minutes, questions } = examOf(channel.id)!;
  const start = () => beginMock(startMock({ id: newOperationId(), channel: channel.id, rule: channel.rule }, makePaper(channel.id, index), Date.now()));
  return (
    <section className="min-h-0 flex-1 overflow-y-auto p-4">
      <h2 className="text-lg font-semibold">Mock exam</h2>
      <p className="mt-1">
        {questions} questions in {minutes} minutes, for 100 points. The clock does not stop, also when you close the app.
      </p>
      {run ? (
        <p className="mt-3">
          Another exam is open.{' '}
          <Link className="link" to={`/quiz?channel=${run.channel}&tab=mock`}>
            Go back to it
          </Link>
        </p>
      ) : (
        <Button variant="primary" className="mt-3" onClick={start}>
          <Play className="h-4 w-4" />
          Start
        </Button>
      )}
      <div className="mt-6 max-w-3xl">
        {isActive ? (
          <PlanCard />
        ) : (
          <Button size="sm" onClick={() => setIsPlanning(true)}>
            <CalendarDays className="h-4 w-4" />
            Make an exam plan
          </Button>
        )}
      </div>
      {isPlanning && <PlanModal plan={null} onClose={() => setIsPlanning(false)} />}
      {query.data.length > 0 && <History reports={query.data} onOpen={setOpenId} />}
    </section>
  );
}

function History({ reports, onOpen }: { reports: QuizReport[]; onOpen: (id: string) => void }) {
  const { formatDateTime } = useDateFormatting();
  return (
    <div className="mt-6 overflow-x-auto">
      <table className="table">
        <thead>
          <tr>
            <th>Date</th>
            <th className="text-right">Points</th>
            <th className="text-right">Right</th>
            <th className="text-right">Time</th>
            <th aria-label="Actions" />
          </tr>
        </thead>
        <tbody className="tabular-nums">
          {reports.map((report) => {
            const { points, maxPoints, right, total, seconds } = mockScore(report);
            return (
              <tr key={report._id}>
                <td>{formatDateTime(report.endedAt)}</td>
                <td className="text-right font-semibold">{points} / {maxPoints}</td>
                <td className="text-right">{right} / {total}</td>
                <td className="text-right">{formatSessionTime(seconds)}</td>
                <td className="text-right">
                  <Button size="sm" onClick={() => onOpen(report._id)}>Open</Button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
