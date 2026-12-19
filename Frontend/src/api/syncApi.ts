import api from './axiosConfig';

export interface ISyncStatus {
  connected: boolean;
  repository: string | null;
  lastSyncAt: string | null;
  lastError: string | null;
  /** Changes of this computer that GitHub does not have yet. */
  pending: number;
  syncing: boolean;
}

export async function getSyncStatusFn() {
  const { data } = await api.get<ISyncStatus>('sync');
  return data;
}

export async function connectSyncFn(body: {
  repository: string;
  token: string;
}) {
  const { data } = await api.put<ISyncStatus>('sync', body);
  return data;
}

export async function runSyncFn() {
  const { data } = await api.post<ISyncStatus>('sync/run');
  return data;
}

export async function disconnectSyncFn() {
  const { data } = await api.delete<ISyncStatus>('sync');
  return data;
}
