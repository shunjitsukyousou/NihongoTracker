import type { DeletedLogView, RestoredLogs } from '../stem/types';
import type { ILog } from '../types';
import api from './axiosConfig';

export type DeletedLog = ILog & { deletedAt: string };

export async function getDeletedLogsFn() {
  return (await api.get<DeletedLog[]>('logs/deleted')).data;
}

export async function restoreLogsFn(ids: string[]) {
  return (await api.post<RestoredLogs>('logs/deleted/restore', { ids })).data;
}

export async function getDeletedStemLogsFn() {
  return (await api.get<DeletedLogView[]>('stem/logs/deleted')).data;
}

export async function restoreStemLogsFn(ids: string[]) {
  return (await api.post<RestoredLogs>('stem/logs/deleted/restore', { ids })).data;
}
