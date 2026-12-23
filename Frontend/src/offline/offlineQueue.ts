import axios from 'axios';
import { useUserDataStore } from '../store/userData';
import type { Levels } from '../api/levelsApi';
import type { ILoginResponse } from '../types';
import { isNativeApp } from '../utils/nativeRuntime';
import axiosInstance from '../api/axiosConfig';
import { forgetConnection } from './connection';
import { createdIds, isGone, requestOf, usesOneOf, type WaitingRecord } from '../stem/waitingRecords';
import {
  changeOfflineOperation,
  getOfflineOperations,
  enqueueOfflineOperation,
  notifyOfflineQueueChanged,
  type OfflineOperation,
  type OfflineOperationType,
} from './offlineStore';

let syncInFlight: Promise<Map<string, unknown>> | null = null;

/** The changes whose screen still waits for the answer. That screen shows the animation itself. */
const awaited = new Set<string>();

/** The changes that went because their record is deleted, with the text for the screen that waits. */
const dropped = new Map<string, string>();

function isNetworkFailure(error: unknown) {
  return axios.isAxiosError(error) && !error.response && !axios.isCancel(error);
}

export async function queueOfflineMutation<T>(
  type: OfflineOperationType,
  payload: Record<string, unknown>,
  fallback: (operationId: string) => T | Promise<T>,
  operationId: string = crypto.randomUUID(),
  isEdit = false,
): Promise<T> {
  if (!isNativeApp())
    throw new Error('Offline actions require the mobile app.');
  const userId = useUserDataStore.getState().user?._id;
  if (!userId) throw new Error('Sign in before saving offline changes.');

  awaited.add(operationId);
  try {
    return await sendQueued({ id: operationId, userId, type, payload }, fallback, isEdit);
  } finally {
    awaited.delete(operationId);
  }
}

async function sendQueued<T>(
  operation: Pick<OfflineOperation, 'id' | 'userId' | 'type' | 'payload'>,
  fallback: (operationId: string) => T | Promise<T>,
  isEdit: boolean,
): Promise<T> {
  const { id, userId } = operation;
  await enqueueOfflineOperation(operation, isEdit);
  const activeResults = await syncInFlight;
  if (useUserDataStore.getState().user?._id !== userId)
    throw new axios.CanceledError('Account changed');
  if (activeResults?.has(id)) return activeResults.get(id) as T;
  const results = await syncOfflineQueue();
  if (useUserDataStore.getState().user?._id !== userId)
    throw new axios.CanceledError('Account changed');
  if (results?.has(id)) return results.get(id) as T;
  const reason = dropped.get(id);
  if (reason) {
    dropped.delete(id);
    throw new Error(reason);
  }
  const saved = (await getOfflineOperations(userId)).find(
    (operation) => operation.id === id,
  );
  if (saved?.status === 'failed') throw new Error(saved.error);
  return fallback(id);
}

async function sendOperation(operation: OfflineOperation) {
  const { type, payload } = operation;
  if (type === 'settings') {
    const endpoints = {
      customization: 'users/me/customization',
      statsLayout: 'users/settings/stats-layout',
      profileLayout: 'users/settings/profile-layout',
      customThemes: 'users/me/custom-themes',
    };
    const key = payload.key as keyof typeof endpoints;
    if (!Object.prototype.hasOwnProperty.call(endpoints, key))
      throw new Error('Unknown offline setting.');
    return axiosInstance.request({
      method: key === 'customThemes' ? 'put' : 'patch',
      url: endpoints[key],
      data: payload.body,
    });
  }
  if (type === 'log') {
    return axiosInstance.post('logs', payload.log, {
      headers: { 'Idempotency-Key': operation.id },
    });
  }
  if (type === 'stemLog') {
    return axiosInstance.post('stem/logs', payload.log, {
      headers: { 'Idempotency-Key': operation.id },
      _madeAt: operation.createdAt,
    });
  }
  if (type === 'stemRecord')
    return axiosInstance.request({ ...requestOf(payload as unknown as WaitingRecord), _madeAt: operation.createdAt });
  if (type === 'stemAttempt') {
    return axiosInstance.post(`stem/exercises/${payload.exerciseId}/attempts`, payload.attempt, {
      headers: { 'Idempotency-Key': operation.id },
    });
  }
  if (type === 'stemExercise')
    return axiosInstance.patch(`stem/exercises/${payload.exerciseId}`, payload.change, { _madeAt: operation.createdAt });
  const form = new FormData();
  Object.entries(payload.fields as Record<string, string>).forEach(
    ([key, value]) => form.append(key, value),
  );
  return axiosInstance.put('/users', form, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
}

/**
 * Changes with the same target must reach the server in order.
 * Logs are independent, so they have no target.
 */
function operationTarget(operation: OfflineOperation): string | null {
  const { type, payload } = operation;
  if (type === 'settings') return `settings:${String(payload.key)}`;
  if (type === 'profile') return 'profile';
  if (type === 'stemExercise') return `stemExercise:${String(payload.exerciseId)}`;
  if (type === 'stemRecord') return `stemRecord:${String(payload.id)}`;
  return null;
}

/** Tells the user that a change went, because its record is deleted on the computer. */
async function reportGone(operation: OfflineOperation) {
  const text = `“${String(operation.payload.name)}” was deleted on your computer, so your change was not saved.`;
  if (awaited.has(operation.id)) {
    dropped.set(operation.id, text);
    return;
  }
  const { toast } = await import('react-toastify');
  toast.warning(text);
}

export async function syncOfflineQueue() {
  if (!isNativeApp() || !navigator.onLine) return;
  if (syncInFlight) return syncInFlight;

  const userId = useUserDataStore.getState().user?._id;
  if (!userId) return;

  syncInFlight = (async () => {
    const operations = await getOfflineOperations(userId);
    const results = new Map<string, unknown>();
    const blocked = new Set<string>();
    // The new records that the computer does not have. A change that names one of them waits too.
    const missing = new Set<string>();
    const block = (operation: OfflineOperation, target: string | null) => {
      if (target) blocked.add(target);
      createdIds(operation).forEach((created) => missing.add(created));
    };
    const mustWait = (operation: OfflineOperation, target: string | null) =>
      (target !== null && blocked.has(target)) || usesOneOf(operation, missing);
    let changed = false;
    // The XP of the STEM logs that waited, with the levels before the first one.
    let late: { xp: number; before: Levels | null } | null = null;
    for (const { id } of operations) {
      if (useUserDataStore.getState().user?._id !== userId) break;
      // The user can change or discard an operation while the earlier ones go out, so read it again.
      let wasAttempted = false;
      const operation = await changeOfflineOperation({ id, userId }, (current) => {
        if (!current || current.status === 'failed') return current;
        const target = operationTarget(current);
        if (mustWait(current, target)) return current;
        wasAttempted = Boolean(current.attempted);
        return { ...current, attempted: true };
      });
      if (!operation) continue;
      const target = operationTarget(operation);
      if (operation.status === 'failed' || mustWait(operation, target)) {
        block(operation, target);
        continue;
      }
      try {
        if (useUserDataStore.getState().user?._id !== userId) break;
        const isLate = operation.type === 'stemLog' && !awaited.has(operation.id);
        if (isLate && !late) {
          const { levelsBefore } = await import('../stem/lateCelebration');
          late = { xp: 0, before: await levelsBefore() };
        }
        const response = await sendOperation(operation);
        if (isLate && late) late.xp += Number(response.data.xp) || 0;
        results.set(operation.id, response.data);
        // The user can take a review back while it goes out.
        const undone = await changeOfflineOperation(operation, (current) =>
          current?.payload.isUndone ? current : undefined,
        );
        if (undone) {
          await axiosInstance.delete(`stem/attempts/${response.data.attemptId}`);
          await changeOfflineOperation(operation, () => undefined);
        }
        changed = true;
      } catch (error) {
        const status = axios.isAxiosError(error)
          ? error.response?.status
          : null;
        if (isGone(operation, error)) {
          await changeOfflineOperation(operation, () => undefined);
          changed = true;
          // The record is deleted, as the user wanted.
          if (operation.payload.action === 'delete') results.set(operation.id, null);
          else await reportGone(operation);
          continue;
        }
        const isRetryable =
          !status || status >= 500 || status === 408 || status === 429;
        // `Offline` comes from the check before the request, so the server cannot have the change.
        const wasSent = !axios.isAxiosError(error) || error.message !== 'Offline';
        await changeOfflineOperation(operation, (current) => current && {
          ...current,
          attempted: wasAttempted || wasSent,
          status: isRetryable ? 'pending' : 'failed',
          error: axios.isAxiosError(error)
            ? String(error.response?.data?.message || error.message)
            : 'The server rejected this change.',
        });
        // A retryable failure usually means the connection is gone, so stop.
        // A rejected change blocks only later changes to the same target.
        if (isRetryable) break;
        block(operation, target);
      }
    }
    if (changed) {
      await refreshOfflineAccount();
      const { default: queryClient } = await import('../queryClient');
      await queryClient.invalidateQueries();
    }
    if (late?.xp) {
      const { celebrateLate } = await import('../stem/lateCelebration');
      void celebrateLate(late.xp, late.before);
    }
    return results;
  })().finally(() => {
    syncInFlight = null;
    notifyOfflineQueueChanged();
  });

  return syncInFlight;
}

export async function retryOfflineQueue() {
  const userId = useUserDataStore.getState().user?._id;
  if (!userId) return;
  forgetConnection();
  const operations = await getOfflineOperations(userId);
  await Promise.all(
    operations
      .filter((operation) => operation.status === 'failed')
      .map((operation) =>
        changeOfflineOperation(operation, (current) =>
          current?.status === 'failed' ? { ...current, status: 'pending', error: undefined } : current,
        ),
      ),
  );
  return syncOfflineQueue();
}

export async function refreshOfflineAccount() {
  const userId = useUserDataStore.getState().user?._id;
  if (!isNativeApp() || !userId) return;
  const response = await axiosInstance
    .get<ILoginResponse>('users/me')
    .catch(() => null);
  if (response && useUserDataStore.getState().user?._id === userId) {
    const { overlayUser } = await import('./offlineViews');
    useUserDataStore.getState().setUser(await overlayUser(response.data));
  }
}

export async function getPendingOfflineLogs(userId: string) {
  const operations = await getOfflineOperations(userId);
  return operations.filter((operation) => operation.type === 'log');
}

export function isOfflineMutationError(error: unknown) {
  return isNativeApp() && isNetworkFailure(error);
}

export async function saveOfflineSetting<T>(
  key:
    | 'customization'
    | 'statsLayout'
    | 'profileLayout'
    | 'customThemes',
  body: Record<string, unknown>,
  send: () => Promise<T>,
  fallback: T,
) {
  if (isNativeApp())
    return queueOfflineMutation('settings', { key, body }, () => fallback);
  try {
    return await send();
  } catch (error) {
    if (!isOfflineMutationError(error)) throw error;
    return queueOfflineMutation('settings', { key, body }, () => fallback);
  }
}
