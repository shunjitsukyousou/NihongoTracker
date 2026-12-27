import { Link, useSearchParams } from 'react-router-dom';
import { useDueReviews } from '../../stem/useDueReviews';
import { useStudyScope } from '../../store/studyScope';
import { plural } from '../../utils/plural';
import { LOG_SESSION } from '../../utils/smallWindow';
import DetectedGames from '../programs/DetectedGames';
import StartNext from './StartNext';
import UnloggedTime from './UnloggedTime';

/** What waits for the user. Nothing shows when nothing waits. */
export default function WaitingRow() {
  const scope = useStudyScope();
  const [params] = useSearchParams();
  return (
    <div className="grid gap-3 empty:hidden md:grid-cols-2">
      {scope !== 'languages' && <DueReviews />}
      {(scope !== 'stem' || params.has(LOG_SESSION)) && <UnloggedTime />}
      {scope !== 'stem' && <DetectedGames />}
      {scope !== 'stem' && <StartNext />}
    </div>
  );
}

function DueReviews() {
  const { count } = useDueReviews();
  if (!count) return null;
  return (
    <section className="surface flex items-center justify-between gap-3 px-4 py-3" aria-label="Reviews due">
      <h2 className="font-semibold tabular-nums">
        {count} {plural(count, 'review', 'reviews')} due
      </h2>
      <Link to="/stem/reviews" className="btn btn-primary btn-sm">
        Review
      </Link>
    </section>
  );
}
