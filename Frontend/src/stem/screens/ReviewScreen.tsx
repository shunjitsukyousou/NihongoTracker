import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CalendarCheck, Dumbbell, Layers, NotebookPen, Settings } from 'lucide-react';
import { MentionsStay } from '../../components/notes/mentionsStay';
import Button from '../../components/ui/Button';
import { BTN } from '../../components/ui/buttons';
import QueryError from '../../components/ui/QueryError';
import { PageLoader } from '../../components/ui/Spinner';
import { plural } from '../../utils/plural';
import NextReviews from '../components/NextReviews';
import ReviewRun from '../components/ReviewRun';
import ReviewSettingsModal from '../components/ReviewSettingsModal';
import { restoredRun, startRun, type ReviewGroup, type ReviewRunState } from '../reviewSession';
import { readReviewRun } from '../savedReviewRun';
import { useDueReviews } from '../useDueReviews';

/** The reviews that are due, and the screen of one review after another. */
export default function ReviewScreen() {
  const [params, setParams] = useSearchParams();
  const { query, today, groups, count } = useDueReviews();
  const [run, setRun] = useState<ReviewRunState | null>(null);
  // The session from before a reload. It starts again when the reviews are here.
  const [saved, setSaved] = useState(() => readReviewRun('reviews', today));
  const [settingsOpen, setSettingsOpen] = useState(false);

  if (query.data && saved) {
    setSaved(null);
    setRun(restoredRun(saved, groups.flatMap((group) => group.exercises), Date.now()));
  }
  if (run) return <MentionsStay value><ReviewRun kind="reviews" start={run} day={today} onEnd={() => setRun(null)} /></MentionsStay>;
  if (!query.data)
    return query.isError ? (
      <QueryError error={query.error} onRetry={() => void query.refetch()} retrying={query.isFetching} />
    ) : (
      <PageLoader />
    );

  // A resource page opens only its own reviews.
  const only = params.get('resource');
  const shown = only ? groups.filter((group) => group.resourceId === only) : groups;
  const start = (parts: ReviewGroup[]) => setRun(startRun(parts.flatMap((group) => group.exercises), Date.now()));
  const total = shown.reduce((sum, group) => sum + group.exercises.length, 0);
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="mr-auto text-3xl font-bold">
          {'Reviews'}
        </h1>
        <div className="order-last flex w-full gap-2 sm:order-none sm:w-auto">
          <Link to="/stem/practice" className={BTN.action}>
            <Dumbbell className="h-4 w-4" />
            Practice
          </Link>
          <Link to="/stem/mistakes" className={BTN.action}>
            <NotebookPen className="h-4 w-4" />
            Mistakes
          </Link>
          <Link to="/stem/cards" className={BTN.action}>
            <Layers className="h-4 w-4" />
            Cards
          </Link>
        </div>
        <Button appearance="ghost" shape="square" aria-label="Review settings" onClick={() => setSettingsOpen(true)}>
          <Settings className="h-5 w-5" />
        </Button>
      </div>
      {total > 0 && <p className="text-lg">{total} due today</p>}
      {only && groups.length > shown.length && (
        <Button size="sm" onClick={() => setParams({}, { replace: true })}>
          Show all {count} reviews
        </Button>
      )}
      {total ? (
        <>
          <ul className="surface divide-y divide-base-300/60">
            {shown.map((group) => (
              <li key={group.key} className="flex items-center gap-3 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <h2 className="font-medium break-words">{group.title}</h2>
                  <p className="text-sm text-base-content/70">
                    {group.exercises.length} due
                    {group.late > 0 && ` · oldest: ${group.late} ${plural(group.late, 'day', 'days')} late`}
                  </p>
                </div>
                <Button size="sm" aria-label={`Start ${group.title}`} onClick={() => start([group])}>
                  Start
                </Button>
              </li>
            ))}
          </ul>
          {shown.length > 1 && (
            <Button variant="primary" onClick={() => start(shown)}>
              Start all
            </Button>
          )}
        </>
      ) : (
        <div className="surface flex flex-col items-center gap-3 px-4 py-12 text-center">
          <CalendarCheck className="h-8 w-8 text-base-content/60" aria-hidden="true" />
          <p>No reviews due today</p>
          {!query.data.inReviews && (
            <p className="max-w-md text-sm text-base-content/70">
              Exercises that you got wrong or marked as unsure come back here, and all your formula cards.
            </p>
          )}
        </div>
      )}
      <NextReviews next={query.data.next} today={today} />
      {settingsOpen && <ReviewSettingsModal onClose={() => setSettingsOpen(false)} />}
    </div>
  );
}
