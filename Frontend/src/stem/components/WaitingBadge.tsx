import { OFFLINE_STATUS_LABELS } from '../../constants/labels';
import type { Waiting } from '../waitingRecords';

/** The mark of a record whose change waits on the phone. */
export default function WaitingBadge({ record }: { record: object }) {
  const { offlineStatus } = record as Waiting<object>;
  if (!offlineStatus) return null;
  return (
    <span className={offlineStatus === 'failed' ? 'badge badge-error badge-sm shrink-0' : 'badge badge-warning badge-sm shrink-0'}>
      {OFFLINE_STATUS_LABELS[offlineStatus]}
    </span>
  );
}
