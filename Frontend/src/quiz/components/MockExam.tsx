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
import { quizLang } from '../language';
import { mockScore, startMock, type MockPaper } from '../mock';
import { examOf, makePaper } from '../mockPaper';
import { beginMock, mockSaved, useMockChoices, useMockStore } from '../mockStore';
import { refreshResults } from '../refresh';
import { useExamPlan } from '../useExamPlan';
import MockQuestions from './MockQuestions';
import MockResult from './MockResult';
import PlanCard from './PlanCard';
import PlanModal from './PlanModal';
import RealPapers, { PaperReader, type PaperView } from './RealPapers';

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
  const { hasChoices } = useMockChoices();
  const { isActive } = useExamPlan();
  const [isPlanning, setIsPlanning] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const [view, setView] = useState<PaperView | null>(null);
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
  if (view) return <PaperReader channel={channel} index={index} view={view} onRead={setView} onPractice={onPractice} />;

  const { minutes, questions, canType = false } = examOf(channel.id)!;
  const begin = (paper: MockPaper) => beginMock(startMock({ id: newOperationId(), channel: channel.id, rule: channel.rule }, paper, Date.now()));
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
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <Button variant="primary" onClick={() => begin(makePaper(channel.id, index, canType && hasChoices))}>
            <Play className="h-4 w-4" />
            Start
          </Button>
          {canType && (
            <div className="join" role="group" aria-label="Answers">
              {[false, true].map((isChoice) => (
                <button
                  key={`${isChoice}`}
                  type="button"
                  aria-pressed={hasChoices === isChoice}
                  className={hasChoices === isChoice ? 'join-item btn btn-primary btn-sm' : 'join-item btn btn-outline btn-sm'}
                  onClick={() => useMockChoices.setState({ hasChoices: isChoice })}
                >
                  {isChoice ? 'Choose A to D' : 'Type the answers'}
                </button>
              ))}
            </div>
          )}
        </div>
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
      <RealPapers channel={channel} reports={query.data} canStart={!run} onStart={begin} onRead={setView} />
      {query.data.length > 0 && <History reports={query.data} channel={channel} onOpen={setOpenId} />}
    </section>
  );
}

function History({ reports, channel, onOpen }: { reports: QuizReport[]; channel: QuizChannel; onOpen: (id: string) => void }) {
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
                <td>
                  {formatDateTime(report.endedAt)}
                  {report.paper && <div className="text-sm text-base-content/70" lang={quizLang(report.title, channel.rule)}>{report.title}</div>}
                  {report.hasChoices && <div className="text-sm text-base-content/70">A to D</div>}
                </td>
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
