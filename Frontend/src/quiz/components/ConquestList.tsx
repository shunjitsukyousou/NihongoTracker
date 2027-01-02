import { useQuery } from '@tanstack/react-query';
import { Flag } from 'lucide-react';
import { getConquestsFn, quizKeys } from '../../api/quizApi';
import Button from '../../components/ui/Button';
import QueryError from '../../components/ui/QueryError';
import { useDateFormatting } from '../../hooks/useDateFormatting';
import type { QuizChannel } from '../channels';
import { cardCount, type DeckIndex } from '../deckTree';
import { quizLang } from '../language';
import { conquestNumbers, namesOf } from '../quizStats';

interface ConquestListProps {
  channel: QuizChannel;
  /** The quizzes of the channel, also the ones of the app. */
  index: DeckIndex;
  /** Leaves out the conquests with all cards. */
  isActiveOnly?: boolean;
  /** Starts a quiz with its names and options, such as "square+circle conquest". */
  onStart: (text: string) => void;
}

/** The conquests of a channel, the last played one first. */
export default function ConquestList({ channel, index, isActiveOnly = false, onStart }: ConquestListProps) {
  const { formatRelativeDate } = useDateFormatting();
  const query = useQuery({ queryKey: quizKeys.conquests(channel.id), queryFn: () => getConquestsFn(channel.id) });
  if (query.isPending) return null;
  if (query.isError) return <QueryError error={query.error} onRetry={() => void query.refetch()} />;
  const conquests = query.data.flatMap((state) => {
    const numbers = conquestNumbers(state, index);
    if (!numbers) return [];
    const isOver = numbers.conquered >= numbers.total;
    return isActiveOnly && isOver ? [] : [{ ...state, ...numbers, isOver }];
  });
  if (!conquests.length) {
    return (
      <p className="py-4 text-base-content/70">
        {isActiveOnly ? 'No active conquests.' : 'No conquests yet.'} Type <code>!quiz name conquest</code> to start one.
      </p>
    );
  }
  return (
    <ul className="divide-y divide-base-content/10">
      {conquests.map(({ decks, title, total, conquered, lastAt, isOver }) => (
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
      ))}
    </ul>
  );
}
