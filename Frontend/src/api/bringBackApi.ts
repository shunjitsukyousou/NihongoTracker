import type { BackupLogView } from '../stem/types';
import type { ILog, VnRouteType } from '../types';
import api from './axiosConfig';

/** Two versions of a record. `now` is the one of the app. */
export interface Versions<T> {
  now: T;
  backup: T;
}

export type BackupLogVersion = ILog & { routeName: string | null };

export interface BackupLogItem extends Versions<BackupLogVersion | null> {
  _id: string;
  backup: BackupLogVersion;
}

export interface BackupStatus {
  status?: string | null;
  completedAt?: string | null;
  startedAt?: string | null;
  hiddenFromList?: boolean | null;
  pass?: number | null;
  score?: number | null;
  /** The status in each other language, by its code. */
  tracks?: Record<string, { status?: string | null; pass?: number | null }> | null;
}

export interface BackupRoute {
  name: string;
  type: VnRouteType;
  spoiler?: number | null;
  completed?: boolean | null;
  /** The place in the order to play, from 0. */
  order?: number | null;
  /** The names of the routes that must be finished before this one opens. */
  after?: string[];
}

export interface TitleRef {
  type: ILog['type'];
  mediaId: string;
}

export interface BackupTitle extends TitleRef {
  media: ILog['media'] | null;
  logs: BackupLogItem[];
  /** Null when the status is the same, or when the app has none. */
  status: Versions<BackupStatus> | null;
  routes: (Versions<BackupRoute> & { _id: string })[];
  /** What the app does not have. */
  missing: { logs: number; status: boolean; routes: number; endings: number; nicknames: boolean };
}

/** What a backup has and the app does not have, or has with other values. */
export interface BackupItems {
  titles: BackupTitle[];
  /** The logs without a title. */
  logs: BackupLogItem[];
  stem: BackupLogView[];
}

/** A title brings only what is missing. The others replace the version of the app too. */
export interface WantedItems {
  titles?: TitleRef[];
  logs?: string[];
  statuses?: TitleRef[];
  routes?: string[];
  stem?: string[];
}

export async function getBackupItemsFn(backup: string) {
  return (await api.get<BackupItems>(`backup/saved/${backup}/items`)).data;
}

export async function bringItemsBackFn(backup: string, wanted: WantedItems) {
  await api.post(`backup/saved/${backup}/items`, wanted);
}
