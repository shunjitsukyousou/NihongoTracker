import type { ILog } from '../types';
import type { OddReason } from '../utils/oddLog';
import api from './axiosConfig';

export type OddLog = ILog & { reasons: OddReason[] };
export type GapField = 'time' | 'chars' | 'pages';
/** With `chars` and `pages`, one of them is enough. */
export type GapLog = ILog & { missing: GapField[] };

interface LogCheckList<T> {
  /** All logs of the list, not only the ones of this part. */
  total: number;
  logs: T[];
  /** The cursor of the next part, or null at the end. */
  next: string | null;
}

export interface LogCheck {
  odd: LogCheckList<OddLog>;
  gaps: LogCheckList<GapLog>;
}

export async function getLogCheckFn(after: { oddAfter?: string; gapsAfter?: string } = {}) {
  return (await api.get<LogCheck>('logs/check', { params: after })).data;
}
