import { Repeat } from 'lucide-react';
import { useTimezone } from '../../hooks/useTimezone';
import type { ILog, IMediaDocument } from '../../types';
import { plural } from '../../utils/plural';
import { passName, repeatWords, withTrack } from '../../utils/repeats';
import { passChangeText, passNumbers, type PassNumbers } from '../../utils/titleNumbers';
import NumbersTable from './NumbersTable';
import PictureButton from '../PictureButton';

/** The first read of a title beside each reread, and beside the reads in other languages. It shows nothing before a second pass has a log. */
export default function ComparePasses({ logs, media }: { logs: ILog[]; media: IMediaDocument }) {
  const { timezone, dayStartHour } = useTimezone();
  const { type } = media;
  const passes = passNumbers(logs, { timezone, dayStartHour, weekStartsOn: 1 });
  if (passes.length < 2) return null;
  const { name, names, first, each } = repeatWords(type);
  const title = passes[0].language ? each : `${first} and ${plural(passes.length - 1, name, names)}`;
  const change = passChangeText(type, passes);
  const counted = (media.tracks ?? [media]).reduce((sum, { repeatCount = 0, trackedRepeats = 0 }) => sum + repeatCount - trackedRepeats, 0);
  const isOpen = ({ pass, language }: PassNumbers) => {
    const track = withTrack(media, language);
    return pass === (track.pass ?? 1) && !track.isCompleted;
  };

  return (
    <section className="card surface" aria-label={title}>
      <div className="card-body">
        <div className="flex items-start justify-between gap-3">
          <h2 className="card-title text-xl flex items-center gap-2">
            <Repeat className="w-5 h-5" />
            {title}
          </h2>
          <PictureButton title={title} />
        </div>
        {change && <p className="text-sm text-base-content/70">{change}</p>}
        <NumbersTable
          label={title}
          columns={passes.map((numbers) => ({
            id: `${numbers.language ?? ''}${numbers.pass}`,
            numbers,
            head: (
              <>
                {passName(type, numbers.pass, numbers.language)}
                {isOpen(numbers) && (
                  <span className="block text-xs font-normal text-base-content/70">Not finished</span>
                )}
              </>
            ),
          }))}
        />
        {counted > 0 && (
          <p className="text-xs text-base-content/70">
            {`${counted} ${plural(counted, name, names)} from before the app ${plural(counted, 'has', 'have')} no logs.`}
          </p>
        )}
      </div>
    </section>
  );
}
