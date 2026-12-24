import { Flame } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useLanguageStudy } from '../../hooks/useStudy';
import { minutesText } from '../../stem/labels';
import { addDays } from '../../stem/studyDays';
import { useStudyNumbers } from '../../stem/useStudyNumbers';
import { useStudyScope } from '../../store/studyScope';
import { useUserDataStore } from '../../store/userData';
import { chartBuckets } from '../../utils/period';
import { numberText } from '../../utils/numberText';
import { plural } from '../../utils/plural';
import QueryError from '../ui/QueryError';
import { useHomeGoals } from './useHomeGoals';

const DAYS = 14;
const GOAL_LIMIT = 4;
const GOAL_COLORS = { both: 'bg-base-content', languages: 'bg-primary', stem: 'bg-accent' } as const;
const TITLE = 'text-sm font-semibold';

/** The time of today, the goals, and the last days of the chosen kind of study. */
export default function TodayCard() {
  const { data, isError, error, isFetching, refetch, chosenName } = useLanguageStudy();
  const scope = useStudyScope();
  if (!data)
    return isError ? (
      <QueryError error={error} onRetry={() => void refetch()} retrying={isFetching} />
    ) : (
      <div className="skeleton h-56 rounded-box" />
    );

  const [hasLanguages, hasStem] = [scope !== 'stem', scope !== 'languages'];
  const byDay = new Map(data.days.map((day) => [day.day, day]));
  const minutesOf = (day: string) => {
    const languages = hasLanguages ? (byDay.get(day)?.languages?.minutes ?? 0) : 0;
    const stem = hasStem ? (byDay.get(day)?.stem?.minutes ?? 0) : 0;
    return { languages, stem, sum: languages + stem };
  };
  const today = minutesOf(data.today);
  const chars = byDay.get(data.today)?.languages?.chars ?? 0;
  const languageLabel = chosenName ?? 'Languages';
  const { languages, stem } = data.streaks;
  const days = (count: number) => `${count} ${plural(count, 'day', 'days')}`;
  const streak =
    scope === 'both'
      ? `${languageLabel} ${days(languages.current)}, STEM ${days(stem.current)}`
      : `${days((scope === 'stem' ? stem : languages).current)} in a row`;

  return (
    <div className="surface grid divide-y divide-base-300 lg:grid-cols-[1fr_1.15fr_1.35fr] lg:divide-x lg:divide-y-0">
      <section className="min-w-0 space-y-3 p-4 sm:p-6" aria-label="Today">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className={TITLE}>Today</h2>
          <Link to="/day" className="link-hover text-sm text-base-content/70">
            See the day
          </Link>
        </div>
        <p className="text-4xl font-bold tabular-nums">{minutesText(today.sum)}</p>
        {scope === 'both' && (
          <>
            <div className="flex h-2.5 gap-0.5 overflow-hidden rounded-full bg-base-300" aria-hidden="true">
              {today.languages > 0 && <div className="bg-primary" style={{ flexGrow: today.languages }} />}
              {today.stem > 0 && <div className="bg-accent" style={{ flexGrow: today.stem }} />}
            </div>
            <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm tabular-nums">
              <li className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-xs bg-primary" aria-hidden="true" />
                {languageLabel} {minutesText(today.languages)}
              </li>
              <li className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-xs bg-accent" aria-hidden="true" />
                STEM {minutesText(today.stem)}
              </li>
            </ul>
          </>
        )}
        {scope === 'languages' && chars > 0 && (
          <p className="text-sm text-base-content/70 tabular-nums">
            {numberText(chars)} {plural(chars, 'character', 'characters')}
          </p>
        )}
        {scope === 'stem' && <ExercisesToday />}
      </section>

      <Goals />

      <section className="min-w-0 space-y-3 p-4 sm:p-6" aria-label="Last 14 days">
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
          <h2 className={TITLE}>Last 14 days</h2>
          <p className="flex items-center gap-1.5 text-sm font-medium tabular-nums">
            <Flame className="h-4 w-4 shrink-0 text-secondary" aria-hidden="true" />
            {streak}
          </p>
        </div>
        <DayBars today={data.today} minutesOf={minutesOf} />
      </section>
    </div>
  );
}

function ExercisesToday() {
  const { numbers } = useStudyNumbers();
  if (!numbers) return null;
  const { exercises, right } = numbers.today;
  return (
    <p className="text-sm text-base-content/70 tabular-nums">
      {exercises} {plural(exercises, 'exercise', 'exercises')}
      {exercises > 0 && `, ${right} right`}
    </p>
  );
}

function Goals() {
  const username = useUserDataStore((state) => state.user?.username);
  const { period, goals, isLoading } = useHomeGoals();
  const page = `/user/${username}/goals`;
  const title = period === 'weekly' && goals.length ? 'Goals this week' : 'Goals today';
  return (
    <section className="min-w-0 space-y-4 p-4 sm:p-6" aria-label="Goals">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className={TITLE}>{title}</h2>
        <Link to={page} className="link-hover text-sm text-base-content/70">
          All goals
        </Link>
      </div>
      {goals.length ? (
        <ul className="space-y-3">
          {goals.slice(0, GOAL_LIMIT).map((goal) => (
            <li key={goal.id} className="space-y-1.5">
              <div className="flex justify-between gap-3 text-sm">
                <span className="min-w-0 truncate font-medium">{goal.name}</span>
                <span className="shrink-0 text-base-content/70 tabular-nums">{goal.text}</span>
              </div>
              <div
                role="progressbar"
                aria-label={goal.name}
                aria-valuetext={goal.text}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(goal.percent)}
                className="h-2 overflow-hidden rounded-full bg-base-300"
              >
                <div className={`h-full rounded-full ${GOAL_COLORS[goal.side]}`} style={{ width: `${goal.percent}%` }} />
              </div>
            </li>
          ))}
        </ul>
      ) : isLoading ? (
        <div className="skeleton h-20 rounded-box" />
      ) : (
        <div className="space-y-3">
          <p className="text-sm text-base-content/70">No goals yet</p>
          <Link to={page} className="btn btn-sm">
            Set a goal
          </Link>
        </div>
      )}
    </section>
  );
}

function DayBars({ today, minutesOf }: { today: string; minutesOf: (day: string) => { languages: number; stem: number; sum: number } }) {
  const { buckets } = chartBuckets(addDays(today, 1 - DAYS), today);
  const bars = buckets.map(({ key, label }) => ({ key, label, ...minutesOf(key) }));
  const most = Math.max(1, ...bars.map(({ sum }) => sum));
  const height = (minutes: number) => ({ height: `${(minutes / most) * 100}%` });
  return (
    <>
      <ul className="flex h-28 gap-1.5">
        {bars.map(({ key, label, languages, stem, sum }) => {
          const text = `${label}: ${minutesText(sum)}`;
          return (
            <li key={key} title={text} className="flex h-full flex-1 flex-col justify-end gap-0.5">
              <span className="sr-only">{text}</span>
              {stem > 0 && <div className={key === today ? 'rounded-xs bg-accent' : 'rounded-xs bg-accent/60'} style={height(stem)} />}
              {languages > 0 && <div className={key === today ? 'rounded-xs bg-primary' : 'rounded-xs bg-primary/60'} style={height(languages)} />}
              {!sum && <div className="h-0.5 rounded-xs bg-base-300" />}
            </li>
          );
        })}
      </ul>
      <div className="flex justify-between text-xs text-base-content/70" aria-hidden="true">
        <span>{bars[0].label}</span>
        <span>Today</span>
      </div>
    </>
  );
}
