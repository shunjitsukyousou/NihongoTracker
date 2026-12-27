import api from './axiosConfig';

export interface WeeklyBackupStatus {
  /** Why the last try failed. Null when it works. */
  problem: string | null;
  /** The day of the newest weekly backup, such as `2026-12-31`. */
  newest: string | null;
  /** The copies in another folder. Null when the owner chose none. */
  copy: BackupCopyStatus | null;
  /** Only the desktop app can show the folder dialog. */
  canPickFolder: boolean;
}

export interface BackupCopyStatus {
  folder: string;
  /** The day of the last weekly backup in the folder. */
  newest: string | null;
  problem: string | null;
}

export interface SourceCheck {
  name: string;
  /** `off` means that the source needs a key and has none. */
  state: 'ok' | 'failed' | 'off';
  problem: string | null;
}

/** The covers of titles with a log or a status, and how many of them this computer has. */
export interface KeptCovers {
  wanted: number;
  kept: number;
}

/** The finished titles whose sequels and seasons the app looks for. */
export interface ReleaseWatch {
  watched: number;
  /** The sequels and seasons that are not out yet. */
  waiting: number;
  checkedAt: string | null;
}

export async function getReleaseWatchFn() {
  return (await api.get<ReleaseWatch>('releases/watch')).data;
}

export async function getKeptCoversFn() {
  return (await api.get<KeptCovers>('media/covers/kept')).data;
}

export async function getWeeklyBackupFn() {
  return (await api.get<WeeklyBackupStatus>('backup/weekly')).data;
}

export async function retryWeeklyBackupFn() {
  return (await api.post<WeeklyBackupStatus>('backup/weekly')).data;
}

/** Sets the folder for the copies of the weekly backups. Null stops them. */
export async function setBackupFolderFn(folder: string | null) {
  return (await api.put<WeeklyBackupStatus>('backup/folder', { folder })).data;
}

/** Opens the folder dialog of the system. Null means that the user canceled. */
export async function pickBackupFolderFn() {
  return (await api.post<{ path: string | null }>('backup/folder/pick')).data.path;
}

/** Sends a request to each source of titles, so call it only for the check-up page. */
export async function checkSourcesFn() {
  return (await api.get<SourceCheck[]>('media/sources/check')).data;
}
