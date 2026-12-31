import { useLevels } from '../../hooks/useLevels';
import { useStudy } from '../../hooks/useStudy';
import { numberText } from '../../utils/numberText';
import { plural } from '../../utils/plural';
import { hoursText } from '../../utils/statsText';
import { studyStreak } from '../../utils/studyCalendar';
import QueryError from '../ui/QueryError';
import LevelBar from './LevelBar';

/** The main level with the totals of the languages and STEM together. */
export default function ProfileTotals() {
  const levels = useLevels();
  const study = useStudy();
  const failed = [levels, study].find((query) => query.isError && !query.data);
  if (failed) return <QueryError error={failed.error} onRetry={() => void failed.refetch()} retrying={failed.isFetching} />;
  if (!levels.data || !study.data) return <div className="skeleton h-44 rounded-box" />;

  const { total } = levels.data;
  const { days, today, totals } = study.data;
  const streak = studyStreak(days, today);
  const daysText = (count: number) => `${numberText(count)} ${plural(count, 'day', 'days')}`;
  const facts = [
    ['Time', hoursText(totals.languages.minutes + totals.stem.minutes)],
    ['XP', numberText(total.xp)],
    ['Streak', daysText(streak.current)],
    ['Longest streak', daysText(streak.longest)],
  ];
  return (
    <section className="space-y-5" aria-label="Level and totals">
      <div>
        <h2 className="mb-3.5 text-4xl leading-none font-bold tracking-tight tabular-nums">Level {total.level}</h2>
        <LevelBar name="Total" node={total} className="progress progress-primary block h-2 w-full" />
        <p className="mt-2 text-xs text-base-content/70 tabular-nums">
          {numberText(Math.max(0, Math.round(total.xp) - total.levelXp))} / {numberText(total.nextLevelXp - total.levelXp)} XP
        </p>
      </div>
      <dl className="grid grid-cols-2 gap-x-4 gap-y-4">
        {facts.map(([name, value]) => (
          <div key={name}>
            <dt className="text-xs text-base-content/70">{name}</dt>
            <dd className="text-xl font-semibold tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
