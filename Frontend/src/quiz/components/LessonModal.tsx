import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { RotateCw } from 'lucide-react';
import Button from '../../components/ui/Button';
import Modal from '../../components/ui/Modal';
import QueryError from '../../components/ui/QueryError';
import { PageLoader } from '../../components/ui/Spinner';
import type { QuizChannel } from '../channels';
import { makeProblem } from '../generators';
import { quizLang } from '../language';
import { hasExample, loadLessons, readLines, type Lesson } from '../lessons/text';
import CardContent from './CardContent';
import CardText from './CardText';

function LessonText({ text }: { text: string }) {
  return (
    <div className="space-y-2 leading-relaxed">
      {readLines(text).map(({ kind, text: words, mark, isInside }, index) => {
        if (kind === 'heading') return <h4 key={index} className="pt-3 font-semibold"><CardText text={words} /></h4>;
        return (
          <div key={index} className={`flex items-baseline gap-2 ${isInside ? 'pl-5' : ''}`}>
            {mark && <span className="min-w-4 shrink-0 text-base-content/70">{mark}</span>}
            <p className="min-w-0 flex-1 overflow-x-auto overflow-y-hidden break-words"><CardText text={words} /></p>
          </div>
        );
      })}
    </div>
  );
}

/** A problem of a quiz with its answer, because the lessons of these quizzes have no example. */
function Example({ quizId }: { quizId: string }) {
  const [problem, setProblem] = useState(() => makeProblem(quizId));
  if (!problem) return null;
  return (
    <section aria-label="Example" className="mt-4 space-y-2 rounded-box bg-base-200 p-4">
      <div className="flex items-center justify-between gap-2">
        <h4 className="font-semibold">例题</h4>
        <Button size="sm" appearance="ghost" onClick={() => setProblem(makeProblem(quizId))}>
          <RotateCw className="h-4 w-4" />
          Another one
        </Button>
      </div>
      <p className="text-sm text-base-content/70">{problem.instructions}</p>
      <CardContent text={problem.question} deckId={quizId} className="text-lg whitespace-pre-wrap" />
      <p>答案：<CardText text={problem.answers[0]} /></p>
      {problem.note && <CardContent isSmall text={problem.note} deckId={quizId} className="text-sm whitespace-pre-line" />}
    </section>
  );
}

interface LessonModalProps {
  channel: QuizChannel;
  ids: string[];
  /** The quiz that gives the example. */
  quizId?: string;
  onClose: () => void;
  /** Starts the quiz that waits for the lesson. */
  onStart?: () => void;
}

export default function LessonModal({ channel, ids, quizId, onClose, onStart }: LessonModalProps) {
  const query = useQuery({ queryKey: ['quiz-lessons', channel.id], queryFn: () => loadLessons(channel.id), staleTime: Infinity });
  const lessons = ids.flatMap((id): Lesson[] => {
    const lesson = query.data?.get(id);
    return lesson ? [lesson] : [];
  });
  return (
    <Modal
      open
      size="lg"
      title="Lesson"
      onClose={onClose}
      actions={
        onStart ? (
          <Button variant="primary" onClick={onStart}>Start the quiz</Button>
        ) : (
          <Button onClick={onClose}>Close</Button>
        )
      }
    >
      {query.isPending && <PageLoader />}
      {query.isError && <QueryError error={query.error} onRetry={() => void query.refetch()} />}
      <div lang={quizLang('中文', channel.rule)}>
        {lessons.map(({ title, text }) => (
          <article key={title} className="mb-6">
            <h3 className="text-xl font-semibold"><CardText text={title} /></h3>
            <LessonText text={text} />
          </article>
        ))}
        {lessons.length > 0 && quizId && !lessons.some(({ text }) => hasExample(text)) && <Example quizId={quizId} />}
      </div>
    </Modal>
  );
}
