import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Play } from 'lucide-react';
import { getRightTimesFn, quizKeys } from '../../api/quizApi';
import Button from '../../components/ui/Button';
import QueryError from '../../components/ui/QueryError';
import type { QuizChannel } from '../channels';
import type { DeckIndex } from '../deckTree';
import { secondsFor } from '../generators';
import { quizLang } from '../language';
import { slowQuizzes } from '../slowQuizzes';
import LessonButton from './LessonButton';

const PAGE = 5;
/** The quizzes of one mix, and its questions for each of them. */
const MIX = 5;
const QUESTIONS = 2;

interface SlowQuizzesProps {
  channel: QuizChannel;
  index: DeckIndex;
  /** Starts a quiz with its names and options, such as "square+circle 10". */
  onStart: (text: string) => void;
}

/** The quizzes of the app that the owner gets right, but too slowly for an exam. Nothing shows without one. */
export default function SlowQuizzes({ channel, index, onStart }: SlowQuizzesProps) {
  const [limit, setLimit] = useState(PAGE);
  const query = useQuery({ queryKey: quizKeys.times(channel.id), queryFn: () => getRightTimesFn(channel.id) });
  if (query.isError) return <QueryError error={query.error} onRetry={() => void query.refetch()} />;
  const slow = slowQuizzes(query.data ?? [], secondsFor).flatMap((quiz) => {
    const deck = index.byId.get(quiz.deckId)?.deck;
    return deck ? [{ ...quiz, deck }] : [];
  });
  if (!slow.length) return null;
  const mix = slow.slice(0, MIX);
  return (
    <section aria-label="Right but slow">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">Right but slow</h2>
        {mix.length > 1 && (
          <Button size="sm" variant="primary" onClick={() => onStart(`${mix.map(({ deck }) => deck.name).join('+')} ${mix.length * QUESTIONS}`)}>
            <Play className="h-4 w-4" />
            Quiz the slowest {mix.length}
          </Button>
        )}
      </div>
      <p className="text-sm text-base-content/70">Your last right answers took two thirds of the time or more.</p>
      <ul className="divide-y divide-base-content/10">
        {slow.slice(0, limit).map(({ deckId, seconds, limit: time, deck }) => (
          <li key={deckId} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
            <span className="min-w-40 flex-1 break-words" lang={quizLang(deck.title, channel.rule)}>{deck.title}</span>
            <span className={`text-sm tabular-nums ${seconds > time ? 'text-error' : 'text-base-content/70'}`}>
              {Math.round(seconds)} s of {time} s
            </span>
            <LessonButton deckId={deckId} title={deck.title} />
            <Button size="sm" shape="square" aria-label={`Start ${deck.title}`} onClick={() => onStart(deck.name)}>
              <Play className="h-4 w-4" />
            </Button>
          </li>
        ))}
      </ul>
      {slow.length > limit && (
        <Button size="sm" className="mt-2" onClick={() => setLimit(limit + PAGE * 2)}>
          Show more
        </Button>
      )}
    </section>
  );
}
