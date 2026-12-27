import { useLanguageColor } from '../../hooks/useLanguageColor';
import { useImmersionLanguages } from '../../hooks/useLogLanguage';
import { useThemeColors } from '../../hooks/useThemeColors';
import type { IUserStats } from '../../types';
import { bestHour, hourText, MIN_HOUR_LOGS, speedByHour } from '../../utils/bestHours';
import { JAPANESE, languageName } from '../../utils/immersionLanguages';
import { numberText } from '../../utils/numberText';
import HourChart from './HourChart';
import { StatsCard } from './StatsParts';

/** The reading speed in each hour of the day. The speeds of two languages do not compare, so each one has its own bars. */
export default function SpeedByHour({ logs }: { logs: NonNullable<IUserStats['readingSpeedData']> }) {
  const { primary } = useThemeColors(1);
  const colorOf = useLanguageColor();
  const learned = useImmersionLanguages();
  const used = new Set(logs.map(({ language }) => language ?? JAPANESE));
  const codes = [...learned.filter((code) => used.has(code)), ...[...used].filter((code) => !learned.includes(code))];
  const rows = codes
    .map((code) => ({ code, speeds: speedByHour(logs.filter(({ language }) => (language ?? JAPANESE) === code)) }))
    .filter(({ speeds }) => speeds.some((speed) => speed !== null));
  const best = rows.flatMap(({ code, speeds }) => {
    const hour = bestHour(speeds);
    return hour ? [{ code, ...hour }] : [];
  });
  return (
    <StatsCard isChart title="Speed by hour of the day">
      {rows.length ? (
        <>
          {best.map(({ code, hour, value }) => (
            <p key={code}>
              {codes.length > 1 ? `${languageName(code)}: fastest` : 'You read fastest'} from {hourText(hour)} to {hourText((hour + 1) % 24)}, with{' '}
              <strong>{numberText(value)}</strong> characters per hour.
            </p>
          ))}
          <HourChart
            label="Characters per hour by hour of the day"
            series={rows.map(({ code, speeds }) => ({
              label: languageName(code),
              color: learned.length > 1 ? colorOf(code) : primary,
              data: speeds,
            }))}
          />
          <p className="text-sm text-base-content/70">
            An hour needs {MIN_HOUR_LOGS} logs and one hour of reading. Easier titles are faster, so choose one type or title to compare the hours well.
          </p>
        </>
      ) : (
        <p className="py-6 text-center text-base-content/70">
          No hour of the day has {MIN_HOUR_LOGS} logs with characters, a time, and one hour of reading in this period.
        </p>
      )}
    </StatsCard>
  );
}
