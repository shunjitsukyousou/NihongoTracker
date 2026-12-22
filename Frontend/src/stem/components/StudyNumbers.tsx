import { Flame } from 'lucide-react';
import { Link } from 'react-router-dom';
import QueryError from '../../components/ui/QueryError';
import { plural } from '../../utils/plural';
import { minutesText } from '../labels';
import type { StudyNumbers as Numbers } from '../studyDays';
import { useDueReviews } from '../useDueReviews';
import { useStudyNumbers } from '../useStudyNumbers';

/** The time and the exercises of today and of this week, and the reviews that are due. */
export default function StudyNumbers({
  boxClass,
  wide = false,
}: {
  boxClass: 'surface' | 'surface-muted';
  /** Three cards beside each other on a wide screen. */
  wide?: boolean;
}) {
  const { query, numbers, streak } = useStudyNumbers();
  if (!numbers)
    return query.isError ? (
      <QueryError
        error={query.error}
        onRetry={() => void query.refetch()}
        retrying={query.isFetching}
      />
    ) : (
      <div className="skeleton h-28 rounded-box" />
    );
  return (
    <div className={wide ? 'grid grid-cols-2 gap-3 sm:grid-cols-3' : 'grid grid-cols-2 gap-3'}>
      <NumberCard title="Today" numbers={numbers.today} streak={streak} boxClass={boxClass} />
      <NumberCard title="This week" numbers={numbers.week} boxClass={boxClass} />
      <DueCard boxClass={boxClass} wide={wide} />
    </div>
  );
}

function DueCard({ boxClass, wide }: { boxClass: string; wide: boolean }) {
  const { query, count } = useDueReviews();
  return (
    <section
      className={`${boxClass} col-span-2 flex min-w-0 items-center justify-between gap-3 p-4 ${wide ? 'sm:col-span-1' : ''}`}
      aria-label="Reviews due"
    >
      <div>
        <h3 className="text-sm text-base-content/70">Reviews due</h3>
        <p className="text-xl font-bold tabular-nums sm:text-2xl">{query.data ? count : '-'}</p>
      </div>
      {count > 0 && (
        <Link to="/stem/reviews" className="btn btn-primary btn-sm">
          Start
        </Link>
      )}
    </section>
  );
}

function NumberCard({ title, numbers, streak = 0, boxClass }: { title: string; numbers: Numbers; streak?: number; boxClass: string }) {
  const { minutes, exercises, right } = numbers;
  return (
    <section className={`${boxClass} min-w-0 p-4`} aria-label={title}>
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm text-base-content/70">{title}</h3>
        {streak > 0 && (
          <span className="flex items-center gap-1 text-sm font-semibold tabular-nums" title="STEM streak">
            <Flame className="h-4 w-4 text-secondary" aria-hidden="true" />
            {streak} {plural(streak, 'day', 'days')}
          </span>
        )}
      </div>
      <p className="text-xl font-bold tabular-nums sm:text-2xl">{minutesText(minutes)}</p>
      <p className="mt-1 text-sm text-base-content/80 tabular-nums">
        {exercises} {plural(exercises, 'exercise', 'exercises')}
        {exercises > 0 && `, ${right} right`}
      </p>
    </section>
  );
}
