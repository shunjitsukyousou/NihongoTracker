import { useQuery } from '@tanstack/react-query';
import { Flag, GraduationCap } from 'lucide-react';
import { getConquestsFn, getQuizTestsFn, quizKeys, type QuizScore, type QuizTest } from '../../api/quizApi';
import Button from '../../components/ui/Button';
import QueryError from '../../components/ui/QueryError';
import { useDateFormatting } from '../../hooks/useDateFormatting';
import type { QuizChannel } from '../channels';
import { cardCount } from '../deckTree';
import { PASS_MARK } from '../run';
import QuizNumbers from './QuizNumbers';

/** The scores of a test that show. An older one is in the reports. */
const SHOWN = 12;

const percentOf = ({ right, total }: QuizScore) => Math.round((right / total) * 100);

interface QuizStatsProps {
  channel: QuizChannel;
  /** Starts a quiz with its names and options, such as "square+circle test". */
  onStart: (text: string) => void;
}

/** The numbers, the conquests, and the tests of a channel. */
export default function QuizStats({ channel, onStart }: QuizStatsProps) {
  return (
    <div className="min-h-0 flex-1 space-y-6 overflow-y-auto p-4">
      <QuizNumbers channel={channel} />
      <Conquests channel={channel} onStart={onStart} />
      <Tests channel={channel} onStart={onStart} />
    </div>
  );
}

function Conquests({ channel, onStart }: QuizStatsProps) {
  const { formatRelativeDate } = useDateFormatting();
  const query = useQuery({ queryKey: quizKeys.conquests(channel.id), queryFn: () => getConquestsFn(channel.id) });
  if (query.isPending) return null;
  if (query.isError) return <QueryError error={query.error} onRetry={() => void query.refetch()} />;
  return (
    <section aria-label="Conquests">
      <h2 className="text-lg font-semibold">Conquests</h2>
      {!query.data.length && (
        <p className="py-4 text-base-content/70">
          No conquests yet. Type <code>!quiz name conquest</code> to start one.
        </p>
      )}
      <ul className="divide-y divide-base-content/10">
        {query.data.map(({ decks, names, title, total, conquered, lastAt }) => {
          const isOver = conquered >= total;
          return (
            <li key={decks.join(' ')} className="flex flex-wrap items-center gap-x-6 gap-y-2 py-3">
              <div className="min-w-40 flex-1">
                <p className="font-medium break-words">{title}</p>
                <p className="text-sm text-base-content/70">
                  {conquered} of {cardCount(total)}, {formatRelativeDate(lastAt)}
                </p>
                <progress
                  aria-label={`Conquest of ${title}`}
                  className={isOver ? 'progress progress-success' : 'progress progress-primary'}
                  value={conquered}
                  max={total}
                />
              </div>
              <Button size="sm" onClick={() => onStart(`${names.join('+')} conquest${isOver ? ' restart' : ''}`)}>
                <Flag className="h-4 w-4" />
                {isOver ? 'Start again' : 'Continue'}
              </Button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function Tests({ channel, onStart }: QuizStatsProps) {
  const tests = useQuery({ queryKey: quizKeys.tests(channel.id), queryFn: () => getQuizTestsFn(channel.id) });
  if (tests.isPending) return null;
  if (tests.isError) return <QueryError error={tests.error} onRetry={() => void tests.refetch()} />;
  return (
    <section aria-label="Tests">
      <h2 className="text-lg font-semibold">Tests</h2>
      {tests.data.length ? (
        <>
          <p className="text-sm text-base-content/70">A test passes with {PASS_MARK}%. It can start again after a day.</p>
          <ul className="divide-y divide-base-content/10">
            {tests.data.map((test) => (
              <TestRow key={test.decks.join(' ')} test={test} onStart={() => onStart(`${test.names.join('+')} test`)} />
            ))}
          </ul>
        </>
      ) : (
        <p className="py-4 text-base-content/70">
          No tests yet. Type <code>!quiz name test</code> to take one.
        </p>
      )}
    </section>
  );
}

function TestRow({ test: { title, names, nextAt, scores }, onStart }: { test: QuizTest; onStart: () => void }) {
  const { formatDateTime, formatDateOnly } = useDateFormatting();
  const best = Math.max(...scores.map(percentOf));
  // From the oldest to the newest one, as a chart reads.
  const shown = scores.slice(0, SHOWN).reverse();
  return (
    <li className="flex flex-wrap items-center gap-x-6 gap-y-2 py-3">
      <div className="min-w-40 flex-1">
        <p className="font-medium break-words">{title}</p>
        <p className="text-sm text-base-content/70">
          Last {percentOf(scores[0])}%, best {best}%
        </p>
      </div>
      <ol aria-label={`Scores of ${title}`} className="flex flex-wrap gap-1">
        {shown.map((score) => (
          <li
            key={score.report}
            title={`${score.right} of ${score.total}, ${formatDateOnly(score.endedAt)}`}
            className={score.isPassed ? 'badge badge-success badge-soft' : 'badge badge-error badge-soft'}
          >
            {percentOf(score)}%
          </li>
        ))}
      </ol>
      {names.length > 0 &&
        (nextAt ? (
          <p className="text-sm text-base-content/70">Next try from {formatDateTime(nextAt)}</p>
        ) : (
          <Button size="sm" onClick={onStart}>
            <GraduationCap className="h-4 w-4" />
            Take the test
          </Button>
        ))}
    </li>
  );
}
