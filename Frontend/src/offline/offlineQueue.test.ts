import { AxiosError } from 'axios';
import { beforeEach, expect, it, vi } from 'vitest';

const { post, remove, send, warn, stores } = vi.hoisted(() => ({
  send: vi.fn(),
  warn: vi.fn(),
  post: vi.fn(),
  remove: vi.fn(),
  stores: { outbox: new Map<string, unknown>() },
}));

/** The part of an IndexedDB store that the outbox uses. One transaction runs at a time. */
vi.mock('./idbStores', () => {
  let last: Promise<unknown> = Promise.resolve();
  const outboxStore = (_mode: string, callback: (store: unknown) => unknown) => {
    const run = last.then(async () => {
      const transaction: Record<string, (() => void) | null> = { abort: () => transaction.onabort?.() };
      const answer = (result: unknown) => {
        const request: { result: unknown; onsuccess?: () => void } = { result: structuredClone(result) };
        queueMicrotask(() => request.onsuccess?.());
        return request;
      };
      const result = callback({
        transaction,
        get: (key: string) => answer(stores.outbox.get(key)),
        getAllKeys: () => answer([...stores.outbox.keys()]),
        put: (value: unknown, key: string) => stores.outbox.set(key, structuredClone(value)),
        delete: (key: string) => stores.outbox.delete(key),
      });
      Promise.resolve(result).catch(() => undefined);
      await new Promise((resolve) => setTimeout(resolve));
      transaction.oncomplete?.();
      return result;
    });
    last = run.catch(() => undefined);
    return run;
  };
  return { outboxStore, apiCacheStore: outboxStore, migrateLegacyEntries: async () => undefined };
});
vi.mock('../api/axiosConfig', () => ({ default: { get: async () => null, post, delete: remove, request: send } }));
vi.mock('react-toastify', () => ({ toast: { warning: warn } }));
vi.mock('../utils/nativeRuntime', () => ({ isNativeApp: () => true, apiBaseUrl: () => '' }));
vi.mock('../store/userData', () => ({
  useUserDataStore: { getState: () => ({ user: { _id: 'owner' } }) },
}));
vi.mock('../queryClient', () => ({ default: { invalidateQueries: vi.fn() } }));
vi.mock('./offlineViews', () => ({}));
vi.mock('./imageCache', () => ({ cacheResponseImages: vi.fn() }));
vi.mock('../stem/lateCelebration', () => ({ levelsBefore: async () => null, celebrateLate: vi.fn() }));

import { queueOfflineMutation, syncOfflineQueue } from './offlineQueue';
import {
  changeableOperation,
  changeOfflineOperation,
  enqueueOfflineOperation,
  getOfflineOperations,
} from './offlineStore';
import { discardWaiting } from '../stem/waitingReviews';

const log = (id: string, minutes: number) =>
  ({ id, userId: 'owner', type: 'stemLog', payload: { log: { minutes } } }) as const;
const review = (id: string) =>
  ({ id, userId: 'owner', type: 'stemAttempt', payload: { exerciseId: id, attempt: {} } }) as const;

/** Queues the operations and stops the sync while the first one is on its way. */
async function startSync(...operations: Parameters<typeof enqueueOfflineOperation>[0][]) {
  for (const operation of operations) {
    await enqueueOfflineOperation(operation);
    // The queue sorts by the time in milliseconds.
    await new Promise((resolve) => setTimeout(resolve, 3));
  }
  let finish = () => {};
  post.mockImplementationOnce(
    () => new Promise((resolve) => (finish = () => resolve({ data: { attemptId: 'saved-first', xp: 0 } }))),
  );
  const sync = syncOfflineQueue();
  await vi.waitFor(() => expect(post).toHaveBeenCalledTimes(1));
  return async () => {
    finish();
    await sync;
  };
}

beforeEach(() => {
  vi.stubGlobal('navigator', { onLine: true });
  stores.outbox.clear();
  post.mockReset().mockResolvedValue({ data: { attemptId: 'saved', xp: 0 } });
  remove.mockReset().mockResolvedValue({});
  send.mockReset().mockResolvedValue({ data: {} });
  warn.mockReset();
});

it('does not send an answer that the user takes back during a sync', async () => {
  const finish = await startSync(review('first'), review('second'));
  expect(await discardWaiting('second')).toBe(true);
  await finish();
  expect(post).toHaveBeenCalledTimes(1);
  expect(remove).not.toHaveBeenCalled();
  expect(await getOfflineOperations('owner')).toEqual([]);
});

it('deletes an answer that the user takes back while it goes out', async () => {
  const finish = await startSync(review('first'));
  expect(await discardWaiting('first')).toBe(true);
  await finish();
  expect(remove).toHaveBeenCalledWith('stem/attempts/saved-first');
  expect(await getOfflineOperations('owner')).toEqual([]);
});

it('keeps an undo when the request fails', async () => {
  await enqueueOfflineOperation(review('first'));
  post.mockImplementationOnce(async () => {
    await discardWaiting('first');
    throw new Error('Connection lost');
  });
  await syncOfflineQueue();
  const [waiting] = await getOfflineOperations('owner');
  expect(waiting.payload.isUndone).toBe(true);
});

it('sends the new version of a log that the user edits during a sync', async () => {
  const finish = await startSync(log('first', 5), log('second', 10));
  await enqueueOfflineOperation(log('second', 25), true);
  await finish();
  expect(post.mock.calls[1][1]).toEqual({ minutes: 25 });
  expect(await getOfflineOperations('owner')).toEqual([]);
});

it('refuses an edit or a discard of a log that goes out', async () => {
  const finish = await startSync(log('first', 10));
  const edit = queueOfflineMutation('stemLog', log('first', 25).payload, () => null, 'first', true);
  await expect(edit).rejects.toThrow('on its way');
  const discard = changeOfflineOperation(log('first', 10), (current) => {
    changeableOperation(current);
    return undefined;
  });
  await expect(discard).rejects.toThrow('on its way');
  await finish();
  const late = queueOfflineMutation('stemLog', log('first', 25).payload, () => null, 'first', true);
  await expect(late).rejects.toThrow('already has');
  expect(post).toHaveBeenCalledTimes(1);
});

const record = (id: string, action: 'create' | 'change' | 'delete') =>
  ({ id: `${id}-${action}`, userId: 'owner', type: 'stemRecord', payload: { kind: 'resource', action, id, name: id, body: { title: id } } }) as const;
const rejected = (status: number, code: string) =>
  new AxiosError('Rejected', '', undefined, null, { status, data: { code, message: code } } as never);

it('sends operations of the same moment in their order', async () => {
  for (const id of ['z', 'm', 'a']) await enqueueOfflineOperation(record(id, 'create'));
  await syncOfflineQueue();
  expect(send.mock.calls.map(([request]) => request.data._id)).toEqual(['z', 'm', 'a']);
});

it('keeps the logs of a new resource that the computer rejected', async () => {
  send.mockRejectedValueOnce(rejected(400, 'stem.invalid'));
  await enqueueOfflineOperation(record('book', 'create'));
  await enqueueOfflineOperation({ ...log('with', 5), payload: { log: { resourceId: 'book' } } });
  await enqueueOfflineOperation(log('without', 5));
  await syncOfflineQueue();
  expect(post).toHaveBeenCalledTimes(1);
  expect((await getOfflineOperations('owner')).map(({ id, status }) => [id, status])).toEqual([['book-create', 'failed'], ['with', 'pending']]);
});

it('drops a change of a deleted record, and tells the user', async () => {
  send.mockRejectedValue(rejected(404, 'stem.resourceNotFound'));
  await enqueueOfflineOperation(record('book', 'change'));
  await syncOfflineQueue();
  expect(warn).toHaveBeenCalledTimes(1);
  await enqueueOfflineOperation(record('book', 'delete'));
  await syncOfflineQueue();
  expect(warn).toHaveBeenCalledTimes(1);
  expect(await getOfflineOperations('owner')).toEqual([]);
  // A screen that waits shows the reason itself.
  const { id, type, payload } = record('book', 'change');
  await expect(queueOfflineMutation(type, payload, () => null, id)).rejects.toThrow('was deleted on your computer');
  expect(warn).toHaveBeenCalledTimes(1);
});
