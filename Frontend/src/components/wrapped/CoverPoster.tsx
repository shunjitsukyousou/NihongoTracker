import type { IWrappedStats } from '../../types';
import { numberText } from '../../utils/numberText';
import { plural } from '../../utils/plural';
import { periodText, periodUnit } from '../../utils/wrappedPeriod';
import { Cover } from './TopMedia';
import { WrappedFrame, type WrappedOwner } from './WrappedParts';

/** More titles than this get smaller covers. */
const FEW = 12;

/** The covers of the titles that the owner finished in a year or a month. */
export default function CoverPoster({
  stats,
  owner,
  blurAdult,
}: {
  stats: IWrappedStats;
  owner: WrappedOwner;
  blurAdult: boolean;
}) {
  const { finished } = stats;
  const count = `${numberText(finished.length)} ${plural(finished.length, 'title', 'titles')}`;
  return (
    <WrappedFrame owner={owner} title={`Finished in ${periodText(stats)}`} summary={`${count} finished`}>
      {finished.length ? (
        <div className="flex flex-wrap justify-center gap-3">
          {finished.map((media) => (
            <Cover
              key={`${media.type}:${media.mediaId}`}
              media={media}
              blurAdult={blurAdult}
              showsTitle
              className={finished.length > FEW ? 'w-[calc((100%-1.5rem)/3)] @lg:w-24 @5xl:w-28' : 'w-[calc((100%-1.5rem)/3)] @lg:w-32 @5xl:w-42'}
            />
          ))}
        </div>
      ) : (
        <p className="py-12 text-center text-sm text-base-content/70">{`No title finished this ${periodUnit(stats)}.`}</p>
      )}
    </WrappedFrame>
  );
}
