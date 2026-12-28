import { useChallenges } from '../../hooks/useStudy';
import QueryError from '../ui/QueryError';
import ChallengeRows from './ChallengeRows';

/** The small goals of this week. */
export default function WeekChallenges() {
  const { data, isError, error, isFetching, refetch } = useChallenges();
  return (
    <section className="space-y-3" aria-label="Challenges">
      <h3 className="text-base font-semibold">Challenges</h3>
      {!data ? (
        isError ? (
          <QueryError error={error} onRetry={() => void refetch()} retrying={isFetching} />
        ) : (
          <div className="skeleton h-28 rounded-box" />
        )
      ) : data.challenges.length ? (
        <ChallengeRows challenges={data.challenges} className="grid gap-5 sm:grid-cols-3" />
      ) : (
        <p className="surface px-4 py-6 text-center text-base-content/70">Challenges start after two weeks with study</p>
      )}
    </section>
  );
}
