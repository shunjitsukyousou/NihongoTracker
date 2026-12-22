import QueryError from '../../components/ui/QueryError';
import { plural } from '../../utils/plural';
import { minutesText } from '../labels';
import type { StudyNumbers as Numbers } from '../studyDays';
import { useStudyNumbers } from '../useStudyNumbers';

/** The time and the exercises of today and of this week. */
export default function StudyNumbers({ boxClass }: { boxClass: 'surface' | 'surface-muted' }) {
  const { query, numbers } = useStudyNumbers();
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
    <div className="grid grid-cols-2 gap-3">
      <NumberCard title="Today" numbers={numbers.today} boxClass={boxClass} />
      <NumberCard title="This week" numbers={numbers.week} boxClass={boxClass} />
    </div>
  );
}

function NumberCard({ title, numbers, boxClass }: { title: string; numbers: Numbers; boxClass: string }) {
  const { minutes, exercises, right } = numbers;
  return (
    <section className={`${boxClass} min-w-0 p-4`} aria-label={title}>
      <h3 className="text-sm text-base-content/70">{title}</h3>
      <p className="text-xl font-bold tabular-nums sm:text-2xl">{minutesText(minutes)}</p>
      <p className="mt-1 text-sm text-base-content/80 tabular-nums">
        {exercises} {plural(exercises, 'exercise', 'exercises')}
        {exercises > 0 && `, ${right} right`}
      </p>
    </section>
  );
}
