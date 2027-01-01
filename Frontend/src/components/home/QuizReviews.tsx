import { Link } from 'react-router-dom';
import { useWaitingQuizzes } from '../../hooks/useWaitingQuizzes';
import { plural } from '../../utils/plural';

/** The quizzes of the app that come back today. The button opens the channel with the most of them. */
export default function QuizReviews() {
  const { count, channel } = useWaitingQuizzes();
  if (!count) return null;
  return (
    <section className="surface flex items-center justify-between gap-3 px-4 py-3" aria-label="Quizzes to review">
      <h2 className="font-semibold tabular-nums">
        {count} {plural(count, 'quiz', 'quizzes')} to review
      </h2>
      <Link to={`/quiz?channel=${channel}`} className="btn btn-primary btn-sm">
        Open
      </Link>
    </section>
  );
}
