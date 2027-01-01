import { useDetectedGames } from '../../hooks/useDetectedGames';
import { useUnloggedTime } from '../../hooks/useUnloggedTime';
import { useWaitingQuizzes } from '../../hooks/useWaitingQuizzes';
import { useDueReviews } from '../../stem/useDueReviews';
import { useStudyScope } from '../../store/studyScope';
import { plural } from '../../utils/plural';
import Button from '../ui/Button';

/** One line in place of the hidden block, only while something waits. */
export default function HiddenWaiting({ onShow }: { onShow: () => void }) {
  const scope = useStudyScope();
  const reviews = useDueReviews().count;
  const { sessions, decks, quizzes } = useUnloggedTime();
  const due = useWaitingQuizzes().count;
  const games = useDetectedGames().length;
  const times = sessions.length + decks.length + quizzes.length;
  const parts = [
    scope !== 'languages' && reviews > 0 && `${reviews} ${plural(reviews, 'review', 'reviews')} due`,
    due > 0 && `${due} ${plural(due, 'quiz', 'quizzes')} to review`,
    times > 0 && `${times} not logged`,
    scope !== 'stem' && games > 0 && `${games} new ${plural(games, 'game', 'games')}`,
  ].filter(Boolean);
  if (!parts.length) return null;
  return (
    <div role="status" className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
      <p className="tabular-nums">{parts.join(', ')}</p>
      <Button size="sm" onClick={onShow}>
        Show
      </Button>
    </div>
  );
}
