import { Gauge } from 'lucide-react';
import { useThemeColors } from '../../hooks/useThemeColors';
import type { ILog, IMediaDocument } from '../../types';
import { plural } from '../../utils/plural';
import { passName } from '../../utils/repeats';
import { speedByVolume, volumeChangeText } from '../../utils/volumeSpeed';
import LineChart from '../LineChart';
import PictureButton from '../PictureButton';

/** The reading speed from the first volume of a series to the last. It shows nothing before the second volume. */
export default function SpeedByVolume({ logs, type }: { logs: ILog[]; type: IMediaDocument['type'] }) {
  const { primary, accent, secondary, warning } = useThemeColors(1);
  const speeds = speedByVolume(logs);
  if (speeds.volumes.length < 2) return null;
  const colors = [primary, accent, secondary, warning];
  const change = volumeChangeText(speeds);
  const { volumes, passes, missing } = speeds;

  return (
    <section className="card surface" aria-label="Speed by volume">
      <div className="card-body">
        <div className="flex items-start justify-between gap-3">
          <h2 className="card-title text-xl flex items-center gap-2">
            <Gauge className="w-5 h-5" />
            Speed by volume
          </h2>
          <PictureButton title="Speed by volume" />
        </div>
        {change && <p className="text-sm text-base-content/70">{change}</p>}
        <div role="img" aria-label="Characters per hour in each volume">
          <LineChart
            compact
            maxLabels={12}
            data={{
              labels: volumes.map((volume) => `Vol. ${volume}`),
              datasets: passes.map(({ pass, language, speeds: values }, index) => ({
                label: passes.length > 1 ? passName(type, pass, language) : 'Characters per hour',
                data: values.map((value) => (value === null ? null : Math.round(value))),
                borderColor: colors[index % colors.length],
                backgroundColor: colors[index % colors.length],
                borderDash: pass > 1 ? [6, 4] : undefined,
                spanGaps: true,
              })),
            }}
          />
        </div>
        {missing > 0 && (
          <p className="text-xs text-base-content/70">
            {`${missing} ${plural(missing, 'log', 'logs')} without a volume, characters, or a time ${plural(missing, 'does', 'do')} not count.`}
          </p>
        )}
      </div>
    </section>
  );
}
