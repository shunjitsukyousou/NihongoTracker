import { useMemo } from 'react';
import { useLanguageColor } from '../../hooks/useLanguageColor';
import { useShownLanguage } from '../../hooks/useShownLanguage';
import { useLanguageStudy } from '../../hooks/useStudy';
import { useThemeColors } from '../../hooks/useThemeColors';
import { useStatsLanguage } from '../../store/statsLanguage';
import type { StudyScope } from '../../store/studyScope';
import { hoursText } from '../../utils/statsText';
import { yearRace } from '../../utils/yearRace';
import LineChart from '../LineChart';
import QueryError from '../ui/QueryError';
import { StatsCard } from './StatsParts';

/** The minutes as `hoursText` shows them, so the difference fits both totals. */
const shown = (minutes: number) => (minutes < 60 ? Math.round(minutes) : Math.round(minutes / 6) * 6);
const hours = (minutes: number | null) => (minutes === null ? null : Math.round(minutes / 6) / 10);

/** The hours of this year as a line that climbs beside the one of last year. */
export default function YearRace({ scope }: { scope: StudyScope }) {
  const { data, error, isFetching, refetch } = useLanguageStudy(scope);
  const { primary } = useThemeColors(1);
  const language = useStatsLanguage();
  const shownLanguage = useShownLanguage();
  const colorOf = useLanguageColor();
  const { baseContent: muted } = useThemeColors(0.5);
  const race = useMemo(() => data && yearRace(data.days, data.today, scope), [data, scope]);
  if (!data || !race)
    return error ? (
      <QueryError error={error} onRetry={() => void refetch()} retrying={isFetching} />
    ) : (
      <div className="skeleton h-96 rounded-box" />
    );

  const year = Number(data.today.slice(0, 4));
  const sides = [scope !== 'stem' && shownLanguage, scope !== 'languages' && 'STEM'].filter((side) => side !== false);
  const { days, now, before, total, sameDay } = race;
  const lead = shown(total) - shown(sameDay);
  const line = (name: number, values: (number | null)[], color: string) => ({
    label: `${name} (hours)`,
    data: values.map(hours),
    borderColor: color,
    backgroundColor: color,
    pointRadius: 0,
    tension: 0,
  });
  return (
    <StatsCard isChart title={before ? 'Race against last year' : 'This year'} pictureDetails={sides}>
      {before ? (
        <div>
          <p className="text-3xl font-bold">
            {lead ? `${hoursText(Math.abs(lead))} ${lead > 0 ? 'ahead' : 'behind'}` : 'Even'}
          </p>
          <p className="text-sm text-base-content/70 tabular-nums">
            {hoursText(total)} this year, {hoursText(sameDay)} last year up to this day
          </p>
        </div>
      ) : (
        <p className="text-3xl font-bold">{hoursText(total)}</p>
      )}
      <div role="img" aria-label={before ? `Hours of ${year} and ${year - 1}` : `Hours of ${year}`}>
        <LineChart
          compact
          maxLabels={12}
          showsLabel={(index) => days[index].isMonthStart}
          data={{
            labels: days.map(({ label }) => label),
            datasets: [line(year, now, language && scope === 'languages' ? colorOf(language) : primary), ...(before ? [line(year - 1, before, muted)] : [])],
          }}
        />
      </div>
    </StatsCard>
  );
}
