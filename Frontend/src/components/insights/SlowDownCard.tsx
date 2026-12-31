import { Hourglass } from 'lucide-react';
import { useSlowDown } from '../../hooks/useSlowDown';
import { useThemeColors } from '../../hooks/useThemeColors';
import { useStatsLanguage } from '../../store/statsLanguage';
import LineChart from '../LineChart';
import PictureButton from '../PictureButton';

const SPEED = 'Speed in % of the first 30 minutes';

/** The reading speed over the time of long sessions. It shows nothing until there are enough of them. */
export default function SlowDownCard() {
  const report = useSlowDown({ language: useStatsLanguage() });
  const colors = useThemeColors(1);
  if (!report) return null;
  const { sessions, points, slowsAfter, percentAfter } = report;
  const last = points[points.length - 1].minutes;

  return (
    <section className="card surface" aria-labelledby="slow-down-title">
      <div className="card-body gap-4">
        <div className="flex items-start justify-between gap-3">
          <h2 id="slow-down-title" className="card-title">
            <Hourglass className="h-5 w-5" />
            When you slow down
          </h2>
          <PictureButton title="When you slow down" />
        </div>
        <div className="surface-muted rounded-box p-4">
          <p className="text-lg font-semibold">
            {slowsAfter ? `You read slower after about ${slowsAfter} minutes` : `No clear slowdown in the first ${last} minutes`}
          </p>
          <p className="mt-1 text-sm text-base-content/70">
            {slowsAfter && percentAfter
              ? `Then you read ${100 - percentAfter}% slower than in the first 30 minutes, in ${sessions} sessions of an hour or more.`
              : `From ${sessions} sessions of an hour or more.`}
          </p>
        </div>
        <div className="min-w-0">
          <h3 className="mb-2 text-sm font-semibold text-base-content/70">{SPEED}</h3>
          <LineChart
            compact
            data={{
              labels: points.map(({ minutes }) => `${minutes} min`),
              datasets: [
                {
                  label: SPEED,
                  data: points.map(({ percent }) => percent),
                  borderColor: colors.primary,
                  backgroundColor: colors.primary,
                },
              ],
            }}
          />
        </div>
        <p className="text-xs text-base-content/70">
          Only sessions with a count of characters over time, from meikipop or the texthooker page.
        </p>
      </div>
    </section>
  );
}
