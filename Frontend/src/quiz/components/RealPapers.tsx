import { useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Play, Trash2, Upload } from 'lucide-react';
import { toast } from 'react-toastify';
import {
  deleteQuizPaperFn, getQuizPaperFn, getQuizPapersFn, importQuizPapersFn, quizKeys, type QuizPaper, type QuizReport,
} from '../../api/quizApi';
import Button from '../../components/ui/Button';
import QueryError from '../../components/ui/QueryError';
import { getApiErrorMessage } from '../../utils/apiError';
import { confirmDialog } from '../../utils/confirmDialog';
import { dayText } from '../../utils/period';
import { plural } from '../../utils/plural';
import type { QuizChannel } from '../channels';
import type { DeckIndex } from '../deckTree';
import { quizLang } from '../language';
import { mockScore, type MockPaper } from '../mock';
import { isOpen, paperExam, questionsOf, questionsOfType } from '../papers';
import { useExamPlan } from '../useExamPlan';
import PaperQuestions from './PaperQuestions';

/** What the reader shows: one paper, or the questions of one type in all open papers. */
export type PaperView = { paper: string } | { type: string; from: string };

const usePapers = (channel: string) => useQuery({ queryKey: quizKeys.papers(channel), queryFn: () => getQuizPapersFn(channel) });

interface RealPapersProps {
  channel: QuizChannel;
  /** The mock exams, the newest first. */
  reports: QuizReport[];
  /** No exam can start while another one is open. */
  canStart: boolean;
  onStart: (paper: MockPaper) => void;
  onRead: (view: PaperView) => void;
}

/** The real papers that the owner imported. They are private, so the app comes without them. */
export default function RealPapers({ channel, reports, canStart, onStart, onRead }: RealPapersProps) {
  const queryClient = useQueryClient();
  const fileRef = useRef<HTMLInputElement>(null);
  const query = usePapers(channel.id);
  const { answer } = useExamPlan();
  const load = useMutation({
    mutationFn: async (file: File) => {
      let content: unknown;
      try {
        content = JSON.parse(await file.text());
      } catch {
        throw new Error('This file has no exam papers');
      }
      return importQuizPapersFn(content);
    },
    onSuccess: async (count) => {
      await queryClient.invalidateQueries({ queryKey: quizKeys.results });
      toast.success(`Imported ${count} ${plural(count, 'paper', 'papers')}`);
    },
    onError: (error) => toast.error(getApiErrorMessage(error, error.message)),
  });
  const start = useMutation({
    mutationFn: async (paper: QuizPaper) => paperExam({ ...paper, ...(await getQuizPaperFn(paper._id)) }),
    onSuccess: onStart,
    onError: (error) => toast.error(getApiErrorMessage(error)),
  });
  const askStart = async (paper: QuizPaper) => {
    const warning = paper.seal ? ' Its questions are new to you only this once.' : '';
    const message = `Start ${paper.title}? You have ${paper.minutes} minutes, and the clock does not stop.${warning}`;
    if (await confirmDialog(message, { confirmLabel: 'Start' })) start.mutate(paper);
  };
  const lastScore = (id: string) => {
    const report = reports.find(({ paper }) => paper === id);
    if (!report) return null;
    const { points, maxPoints } = mockScore(report);
    return `${points} / ${maxPoints}`;
  };
  const papers = query.data ?? [];

  return (
    <section aria-label="Real papers" className="mt-6 max-w-3xl">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="text-lg font-semibold">Real papers</h2>
        <Button size="sm" loading={load.isPending} onClick={() => fileRef.current?.click()}>
          <Upload className="h-4 w-4" />
          Import papers
        </Button>
        <input
          ref={fileRef}
          type="file"
          accept=".json,application/json"
          className="hidden"
          aria-label="File with papers"
          onChange={(event) => {
            const file = event.target.files?.[0];
            // The same file can come again after a change.
            event.target.value = '';
            if (file) load.mutate(file);
          }}
        />
      </div>
      {query.isError && <QueryError error={query.error} onRetry={() => void query.refetch()} />}
      <ul className="divide-y divide-base-content/10">
        {papers.map((paper) => (
          <li key={paper._id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
            <span className="min-w-40 flex-1">
              <span className="font-medium" lang={quizLang(paper.title, channel.rule)}>{paper.title}</span>
              {paper.seal && <span className="badge badge-sm ml-2">Not seen yet</span>}
            </span>
            {lastScore(paper._id) && <span className="tabular-nums">{lastScore(paper._id)}</span>}
            {paper.seal === 'hidden' ? (
              <span className="text-sm text-base-content/70">{answer?.plan && `Opens after ${dayText(answer.plan.reviewUntil)}`}</span>
            ) : (
              <div className="flex gap-2">
                {!paper.seal && <Button size="sm" onClick={() => onRead({ paper: paper._id })}>Read</Button>}
                {canStart && (
                  <Button size="sm" disabled={start.isPending} onClick={() => void askStart(paper)}>
                    <Play className="h-4 w-4" />
                    Take it
                  </Button>
                )}
              </div>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

interface PaperReaderProps {
  channel: QuizChannel;
  index: DeckIndex;
  view: PaperView;
  onRead: (view: PaperView | null) => void;
  onPractice: (name: string) => void;
}

/** A paper that is open, with its solutions. */
export function PaperReader({ channel, index, view, onRead, onPractice }: PaperReaderProps) {
  const queryClient = useQueryClient();
  const { data: papers = [] } = usePapers(channel.id);
  const [isDeleting, setIsDeleting] = useState(false);
  const paper = 'paper' in view ? papers.filter(isOpen).find(({ _id }) => _id === view.paper) : undefined;
  const isMixed = 'type' in view;
  const questions = isMixed ? questionsOfType(papers, view.type) : paper ? questionsOf(paper) : [];
  const title = isMixed ? view.type : (paper?.title ?? '');
  const askDelete = async (id: string) => {
    if (!(await confirmDialog(`Delete ${title}? The results of its exams stay.`, { destructive: true, confirmLabel: 'Delete' }))) return;
    setIsDeleting(true);
    try {
      await deleteQuizPaperFn(id);
      onRead(null);
      await queryClient.invalidateQueries({ queryKey: quizKeys.papers(channel.id) });
    } catch (error) {
      setIsDeleting(false);
      toast.error(getApiErrorMessage(error));
    }
  };
  return (
    <section aria-label="Paper" className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
      <div className="flex flex-wrap items-center gap-3">
        <Button size="sm" appearance="ghost" onClick={() => onRead(isMixed ? { paper: view.from } : null)}>
          <ArrowLeft className="h-4 w-4" />
          {isMixed ? 'Whole paper' : 'All papers'}
        </Button>
        <h2 className="text-lg font-semibold" lang={quizLang(title, channel.rule)}>{title}</h2>
        {paper && (
          <Button size="sm" appearance="ghost" className="ml-auto" loading={isDeleting} onClick={() => void askDelete(paper._id)}>
            <Trash2 className="h-4 w-4" />
            Delete
          </Button>
        )}
      </div>
      <PaperQuestions
        key={title}
        questions={questions}
        index={index}
        rule={channel.rule}
        isMixed={isMixed}
        onType={(type) => 'paper' in view && onRead({ type, from: view.paper })}
        onPractice={onPractice}
      />
    </section>
  );
}
