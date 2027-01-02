import { MEDIA_STATUS_CONFIG } from '../../constants/mediaStatusConfig';
import { useListedStatus } from '../../hooks/useListedStatus';
import type { IMediaDocument } from '../../types';

interface StatusBadgeProps {
  title: Pick<IMediaDocument, 'type' | 'contentId'>;
  /** A card with a button at the top needs the badge at the bottom. */
  place?: 'top' | 'bottom';
}

/** The status of a title, in the right corner of its cover. */
export default function StatusBadge({ title, place = 'top' }: StatusBadgeProps) {
  const status = useListedStatus(title);
  if (!status || status === 'unset') return null;
  const { label, badgeClass, icon: Icon } = MEDIA_STATUS_CONFIG[status];
  return (
    <span className={`badge ${badgeClass} absolute right-1.5 ${place === 'top' ? 'top-1.5' : 'bottom-1.5'} size-6 rounded-full p-0`} title={label}>
      <Icon className="size-3.5" role="img" aria-label={label} />
    </span>
  );
}
