import { Circle } from 'lucide-react';
import { MEDIA_STATUS_LABELS } from '../../constants/labels';
import { MEDIA_STATUS_CONFIG } from '../../constants/mediaStatusConfig';
import { mediaTypeConfig } from '../../constants/mediaTypeConfig';
import { useDateFormatting } from '../../hooks/useDateFormatting';
import type { IMediaDocument } from '../../types';
import { getMediaStatus } from '../../utils/immersionList';
import { workLeft } from '../../utils/immersionListStats';
import { EPISODE_TYPES } from '../../utils/logTypes';
import { plural } from '../../utils/plural';
import { repeatingLabel, statusText } from '../../utils/repeats';

/** The texts of a title for its card and its row. */
export function useListTitle(media: IMediaDocument) {
  const { formatNumber, formatRelativeDate } = useDateFormatting();
  const status = getMediaStatus(media);
  const { label: typeLabel, icon: TypeIcon, color: typeColor } = mediaTypeConfig(media.type);

  const amount = () => {
    const { episodes: total, totalEpisodes: seen = 0, totalChars: chars = 0, totalTime: minutes = 0 } = media;
    if (EPISODE_TYPES.includes(media.type) && (seen || total)) {
      const shown = total ?? seen;
      const start = seen && total ? `${formatNumber(seen)} / ` : '';
      return `${start}${formatNumber(shown)} ${plural(shown, 'episode', 'episodes')}`;
    }
    if (chars) return `${formatNumber(chars)} characters`;
    if (minutes) return minutes < 60 ? `${formatNumber(minutes)} min` : `${formatNumber(minutes / 60, { maximumFractionDigits: 1 })} h`;
    return typeLabel;
  };

  const last = media.lastLogDate ? formatRelativeDate(media.lastLogDate) : status === 'planning' && !media.logCount ? 'Not started' : null;
  const { progress } = workLeft(media);
  return {
    typeLabel,
    TypeIcon,
    typeColor,
    amount: amount(),
    /** The last log, after the name of an open repeat. */
    when: [repeatingLabel(media), last].filter(Boolean).join(', '),
    statusLabel: statusText(media, MEDIA_STATUS_LABELS[status]),
    StatusIcon: status === 'unset' ? Circle : MEDIA_STATUS_CONFIG[status].icon,
    statusColor: status === 'unset' ? 'text-base-content/70' : MEDIA_STATUS_CONFIG[status].textClass,
    /** The read or watched part from 0 to 1, only for a title that the owner started and did not finish. */
    progress: progress && status !== 'completed' && progress < 1 ? progress : null,
  };
}
