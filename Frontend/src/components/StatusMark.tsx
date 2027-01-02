import { Circle } from 'lucide-react';
import { MEDIA_STATUS_LABELS } from '../constants/labels';
import { MEDIA_STATUS_CONFIG } from '../constants/mediaStatusConfig';
import type { SearchResultType } from '../types';
import { getMediaStatus } from '../utils/immersionList';
import { repeatingLabel } from '../utils/repeats';

/** The status of a search result, or an empty circle for a title without one. */
function StatusMark({ media }: { media: SearchResultType }) {
  // A YouTube channel has no status.
  if (media.type === 'video') return null;
  const status = getMediaStatus(media);
  const label = repeatingLabel(media) ?? MEDIA_STATUS_LABELS[status];

  if (status === 'unset') {
    return (
      <span className="badge badge-sm badge-ghost flex-shrink-0 px-1" title={label}>
        <Circle className="w-3 h-3 text-base-content/60" />
        <span className="sr-only">{label}</span>
      </span>
    );
  }
  const { icon: StatusIcon, textClass } = MEDIA_STATUS_CONFIG[status];
  return (
    <span className="badge badge-sm badge-ghost gap-1 flex-shrink-0 whitespace-nowrap px-1 sm:px-2" title={label}>
      <StatusIcon className={`w-3 h-3 ${textClass}`} />
      <span className="sr-only sm:not-sr-only">{label}</span>
    </span>
  );
}

export default StatusMark;
