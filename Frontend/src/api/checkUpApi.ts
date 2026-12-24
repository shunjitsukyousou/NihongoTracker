import api from './axiosConfig';

export interface WeeklyBackupStatus {
  /** Why the last try failed. Null when it works. */
  problem: string | null;
  /** The day of the newest weekly backup, such as `2026-12-31`. */
  newest: string | null;
}

export interface SourceCheck {
  name: string;
  /** `off` means that the source needs a key and has none. */
  state: 'ok' | 'failed' | 'off';
  problem: string | null;
}

export async function getWeeklyBackupFn() {
  return (await api.get<WeeklyBackupStatus>('backup/weekly')).data;
}

export async function retryWeeklyBackupFn() {
  return (await api.post<WeeklyBackupStatus>('backup/weekly')).data;
}

/** Sends a request to each source of titles, so call it only for the check-up page. */
export async function checkSourcesFn() {
  return (await api.get<SourceCheck[]>('media/sources/check')).data;
}
