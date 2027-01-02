import type { LogGroup } from '../utils/logGroups';
import LogCard from './LogCard';
import PlaylistBatchCard from './PlaylistBatchCard';

/** A language log of the activity, or the videos of one playlist. */
export default function ActivityLog({ group: { logs, isPlaylist }, user }: { group: LogGroup; user?: string }) {
  return isPlaylist ? <PlaylistBatchCard logs={logs} user={user} /> : <LogCard log={logs[0]} user={user} isRow />;
}
