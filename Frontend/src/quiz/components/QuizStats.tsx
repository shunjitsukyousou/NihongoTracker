import { useQuery } from '@tanstack/react-query';
import { Flag, GraduationCap } from 'lucide-react';
import { getConquestsFn, getQuizTestsFn, quizKeys, type QuizScore, type QuizTest } from '../../api/quizApi';
import Button from '../../components/ui/Button';
import QueryError from '../../components/ui/QueryError';
import { useDateFormatting } from '../../hooks/useDateFormatting';
import type { AnswerRule } from '../answers';
import type { QuizChannel } from '../channels';
import { cardCount, type DeckIndex } from '../deckTree';
import { quizLang } from '../language';
import { conquestNumbers, namesOf } from '../quizStats';
import { PASS_MARK } from '../run';
import QuizNumbers from './QuizNumbers';
import SlowQuizzes from './SlowQuizzes';

/** The scores of a test that show. An older one is in the reports. */
const SHOWN = 12;

const percentOf = ({ right, total }: QuizScore) => Math.round((right / total) * 100);

interface QuizStatsProps {
  channel: QuizChannel;
  /** The quizzes of the channel, also the ones of the app. */
  index: DeckIndex;
  /** Starts a quiz with its names and options, such as "square+circle test". */
  onStart: (text: string) => void;
}

/** The numbers, the conquests, and the tests of a channel. */
export default function QuizStats({ channel, index, onStart }: QuizStatsProps) {
  return (
    <div className="min-h-0 flex-1 space-y-6 overflow-y-auto p-4">
      <QuizNumbers channel={channel} index={index} />
      <SlowQuizzes channel={channel} index={index} onStart={onStart} />
      <Conquests channel={channel} index={index} onStart={onStart} />
      <Tests channel={channel} index={index} onStart={onStart} />
    </div>
  );
}

function Conquests({ channel, index, onStart }: QuizStatsProps) {
  const { formatRelativeDate } = useDateFormatting();
  const query = useQuery({ queryKey: quizKeys.conquests(channel.id), queryFn: () => getConquestsFn(channel.id) });
  if (query.isPending) return null;
  if (query.isError) return <QueryError error={query.error} onRetry={() => void query.refetch()} />;
  const conquests = query.data.flatMap((state) => {
    const numbers = conquestNumbers(state, index);
    return numbers ? [{ ...state, ...numbers }] : [];
  });
  return (
    <section aria-label="Conquests">
      <h2 className="text-lg font-semibold">Conquests</h2>
      {!conquests.length && (
        <p className="py-4 text-base-content/70">
          No conquests yet. Type <code>!quiz name conquest</code> to start one.
        </p>
      )}
      <ul className="divide-y divide-base-content/10">
        {conquests.map(({ decks, title, total, conquered, lastAt }) => {
          const isOver = conquered >= total;
          return (
            <li key={decks.join(' ')} className="flex flex-wrap items-center gap-x-6 gap-y-2 py-3">
              <div className="min-w-40 flex-1">
                <p className="font-medium break-words" lang={quizLang(title, channel.rule)}>{title}</p>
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
              <Button size="sm" onClick={() => onStart(`${namesOf(index, decks).join('+')} conquest${isOver ? ' restart' : ''}`)}>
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

function Tests({ channel, index, onStart }: QuizStatsProps) {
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
              <TestRow
                key={test.decks.join(' ')}
                test={test}
                names={namesOf(index, test.decks)}
                rule={channel.rule}
                onStart={(names) => onStart(`${names.join('+')} test`)}
              />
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

interface TestRowProps {
  test: QuizTest;
  names: string[];
  rule: AnswerRule;
  onStart: (names: string[]) => void;
}

function TestRow({ test: { title, nextAt, scores }, names, rule, onStart }: TestRowProps) {
  const { formatDateTime, formatDateOnly } = useDateFormatting();
  const best = Math.max(...scores.map(percentOf));
  // From the oldest to the newest one, as a chart reads.
  const shown = scores.slice(0, SHOWN).reverse();
  return (
    <li className="flex flex-wrap items-center gap-x-6 gap-y-2 py-3">
      <div className="min-w-40 flex-1">
        <p className="font-medium break-words" lang={quizLang(title, rule)}>{title}</p>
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
          <Button size="sm" onClick={() => onStart(names)}>
            <GraduationCap className="h-4 w-4" />
            Take the test
          </Button>
        ))}
    </li>
  );
}
