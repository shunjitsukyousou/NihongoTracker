import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Pencil } from 'lucide-react';
import { MentionsStay } from '../../components/notes/mentionsStay';
import Button from '../../components/ui/Button';
import { BTN } from '../../components/ui/buttons';
import QueryError from '../../components/ui/QueryError';
import { PageLoader } from '../../components/ui/Spinner';
import ReviewRun from '../components/ReviewRun';
import TopicChips from '../components/TopicChips';
import TopicSelectModal from '../components/TopicSelectModal';
import { usePractice, useStemTopics } from '../queries';
import { startRun, type ReviewRunState } from '../reviewSession';
import { readReviewRun } from '../savedReviewRun';
import { PRACTICE_SOURCES, type PracticeSource } from '../types';
import { useAddressFilters } from '../useAddressFilters';
import { useDueReviews } from '../useDueReviews';

const COUNTS = [5, 10, 20];
const DEFAULT_COUNT = 10;
const SOURCE_LABELS: Record<PracticeSource, string> = { tried: 'Tried', new: 'New' };

/** A run of exercises from the skills in the address, also when none is due. */
export default function PracticeScreen() {
  const { params, set } = useAddressFilters();
  const { tree } = useStemTopics();
  const { today } = useDueReviews();
  // A run from before a reload goes on at once.
  const [run, setRun] = useState<ReviewRunState | null>(() => readReviewRun('practice', today));
  const [choosing, setChoosing] = useState(false);

  const topics = params.get('topics')?.split(',').filter(Boolean) ?? [];
  const count = COUNTS.find((other) => String(other) === params.get('count')) ?? DEFAULT_COUNT;
  const source = PRACTICE_SOURCES.find((other) => other === params.get('source'));
  const query = usePractice({ topics, count, source }, topics.length > 0 && !run);

  if (run) return <MentionsStay value><ReviewRun kind="practice" start={run} day={today} onEnd={() => setRun(null)} /></MentionsStay>;
  const choose = (ids: string[]) => set('topics', ids.join(',') || null);
  const { data } = query;
  return (
    <div className="space-y-4">
      <Link
        to="/stem/reviews"
        className="inline-flex items-center gap-1.5 text-sm text-base-content/70 hover:text-base-content"
      >
        <ArrowLeft className="h-4 w-4" />
        Reviews
      </Link>
      <h1 className="text-3xl font-bold">Practice</h1>
      <section className="surface space-y-4 p-4 sm:p-6" aria-label="Exercises to practice">
        <div className="flex flex-wrap items-center gap-2">
          <TopicChips tree={tree} topics={topics} onRemove={(id) => choose(topics.filter((other) => other !== id))} />
          <Button size="sm" onClick={() => setChoosing(true)}>
            <Pencil className="h-4 w-4" />
            Choose skills
          </Button>
        </div>
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
          <div role="group" aria-label="Kind of exercises" className="join">
            {[undefined, ...PRACTICE_SOURCES].map((other) => (
              <button
                key={other ?? 'mix'}
                type="button"
                aria-pressed={source === other}
                className={source === other ? BTN.segmentActive : BTN.segment}
                onClick={() => set('source', other ?? null)}
              >
                {other ? SOURCE_LABELS[other] : 'Mix'}
              </button>
            ))}
          </div>
          <div role="group" aria-label="Number of exercises" className="join">
            {COUNTS.map((other) => (
              <button
                key={other}
                type="button"
                aria-pressed={count === other}
                className={count === other ? BTN.segmentActive : BTN.segment}
                onClick={() => set('count', other === DEFAULT_COUNT ? null : String(other))}
              >
                {other}
              </button>
            ))}
          </div>
        </div>
        {topics.length > 0 &&
          (!data ? (
            query.isError ? (
              <QueryError error={query.error} onRetry={() => void query.refetch()} retrying={query.isFetching} />
            ) : (
              <PageLoader />
            )
          ) : (
            <>
              <p className="text-sm text-base-content/70 tabular-nums">
                {data.tried} tried, {data.untried} new
              </p>
              {data.exercises.length > 0 ? (
                <Button
                  variant="primary"
                  // After a practice, the old choice shows until the new one is here.
                  disabled={query.isFetching}
                  onClick={() => setRun(startRun(data.exercises, Date.now()))}
                >
                  Start {data.exercises.length}
                </Button>
              ) : (
                <p>No exercises here.</p>
              )}
              {!data.untried && (
                <p className="text-sm text-base-content/70">
                  New exercises come from the sections of your books that have these skills and a number of exercises.
                </p>
              )}
            </>
          ))}
      </section>
      {choosing && (
        <TopicSelectModal
          title="Skills to practice"
          selected={topics}
          onSelect={(ids) => {
            choose(ids);
            setChoosing(false);
          }}
          onClose={() => setChoosing(false)}
        />
      )}
    </div>
  );
}
