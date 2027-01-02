import type { ILog } from '../types';

export interface LogGroup {
  key: string;
  logs: ILog[];
  /** The logs are the videos of one playlist. */
  isPlaylist: boolean;
}

/** The logs as entries of the activity. The videos of a playlist are one entry, at the place of the first one. */
export function groupLogs(logs: ILog[]): LogGroup[] {
  const groups = new Map<string, LogGroup>();
  for (const log of logs) {
    const batch = log.playlistBatchId?.trim();
    const key = batch || `single:${log._id}`;
    const group = groups.get(key);
    if (group) group.logs.push(log);
    else groups.set(key, { key, logs: [log], isPlaylist: Boolean(batch) });
  }
  return [...groups.values()];
}
