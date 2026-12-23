import { delMany, entries, get, keys, set } from 'idb-keyval';
import { cacheResponseImages } from './imageCache';
import { apiCacheStore, migrateLegacyEntries, outboxStore } from './idbStores';

const CACHE_TTL_MS = 30 * 24 * 60 * 60 * 1000;
/** The statistics with filters alone can need about 500, see `prefetchFilters`. */
const MAX_CACHED_RESPONSES = 1000;
const QUEUE_EVENT = 'nihongo:offline-queue-change';

/**
 * Do not keep responses that are useless offline or that change with each keystroke.
 * Offline media search reads `mediaCache` instead of these responses.
 * A cached immersion presence would show an old session as live.
 */
const UNCACHED_REQUESTS =
  /\/api\/(?:media\/(?:search|multi-search|utils|youtube)|users\/[^/]+\/immersion-presence)\b/;

/** Image URLs are cached only from responses that the app shows offline. */
const IMAGE_SOURCE_REQUESTS =
  /\/api\/(?:users\/[^/?]+(?:\/(?:logs|recentlogs|dashboard))?|users\/me(?:\/customization)?|media\/[^/?]+\/[^/?]+|stem\/(?:resources|logs)(?:\/[^/?]+)?)(?:\?|$)/;

function isCacheableRequest(requestKey: string) {
  return !UNCACHED_REQUESTS.test(requestKey);
}

export type OfflineOperationType =
  | 'log'
  | 'stemLog'
  | 'stemAttempt'
  | 'stemExercise'
  | 'stemRecord'
  | 'profile'
  | 'settings';

export interface OfflineOperation {
  id: string;
  userId: string;
  type: OfflineOperationType;
  payload: Record<string, unknown>;
  createdAt: number;
  status: 'pending' | 'failed';
  error?: string;
  attempted?: boolean;
}

interface CachedApiResponse {
  data: unknown;
  storedAt: number;
}

const cacheKey = (userId: string, requestKey: string) =>
  `nihongo:api:${userId}:${requestKey}`;
const operationKey = (operation: Pick<OfflineOperation, 'id' | 'userId'>) =>
  `nihongo:outbox:${operation.userId}:${operation.id}`;

export function notifyOfflineQueueChanged() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(QUEUE_EVENT));
  }
}

export function offlineQueueEventName() {
  return QUEUE_EVENT;
}

export async function cacheApiResponse(
  userId: string,
  requestKey: string,
  data: unknown,
) {
  if (!isCacheableRequest(requestKey)) return;
  await set(
    cacheKey(userId, requestKey),
    { data, storedAt: Date.now() } satisfies CachedApiResponse,
    apiCacheStore,
  );
  if (IMAGE_SOURCE_REQUESTS.test(requestKey))
    void cacheResponseImages(userId, data).catch(() => undefined);
}

export async function readCachedApiResponse(
  userId: string,
  requestKey: string,
): Promise<unknown | null> {
  const cached = await get<CachedApiResponse>(
    cacheKey(userId, requestKey),
    apiCacheStore,
  );
  if (!cached || Date.now() - cached.storedAt > CACHE_TTL_MS) return null;
  return cached.data;
}

/** Delete expired responses and keep only the most recent responses. */
export async function pruneApiCache(userId: string) {
  const prefix = `nihongo:api:${userId}:`;
  const now = Date.now();
  const cached = (await entries<string, CachedApiResponse>(apiCacheStore))
    .filter(([key]) => typeof key === 'string' && key.startsWith(prefix))
    .sort(([, left], [, right]) => (right?.storedAt ?? 0) - (left?.storedAt ?? 0));
  const stale = cached
    .filter(
      ([, value], index) =>
        index >= MAX_CACHED_RESPONSES ||
        !value ||
        now - value.storedAt > CACHE_TTL_MS,
    )
    .map(([key]) => key);
  if (stale.length) await delMany(stale, apiCacheStore);
}

/**
 * Changes the stored operation in one transaction, so a sync and a change of the user cannot
 * overwrite each other. `change` gets undefined for an operation that is gone.
 * Its answer replaces the operation, and undefined deletes it.
 */
export async function changeOfflineOperation(
  operation: Pick<OfflineOperation, 'id' | 'userId'>,
  change: (current: OfflineOperation | undefined) => OfflineOperation | undefined,
) {
  const key = operationKey(operation);
  const { current, next } = await outboxStore(
    'readwrite',
    (store) =>
      new Promise<{ current?: OfflineOperation; next?: OfflineOperation }>((resolve, reject) => {
        const { transaction } = store;
        const request = store.get(key);
        let result = {};
        request.onsuccess = () => {
          const current = request.result as OfflineOperation | undefined;
          try {
            const next = change(current);
            result = { current, next };
            if (next === current) return;
            if (next) store.put(next, key);
            else store.delete(key);
          } catch (error) {
            reject(error);
            transaction.abort();
          }
        };
        transaction.oncomplete = () => resolve(result);
        transaction.onabort = transaction.onerror = () => reject(transaction.error);
      }),
  );
  if (next !== current) notifyOfflineQueueChanged();
  return next;
}

/** After the first attempt the computer can have the change, so only a rejected change stays open. */
export function canChangeOperation(operation: OfflineOperation) {
  return !operation.attempted || operation.status === 'failed';
}

/** Returns the operation when the user can still change it. If not, throws an error for the user. */
export function changeableOperation(current: OfflineOperation | undefined) {
  if (!current) throw new Error('Your computer already has this change.');
  if (!canChangeOperation(current))
    throw new Error('This change is on its way to your computer. Try again when it has arrived.');
  return current;
}

let lastCreatedAt = 0;

/** With `isEdit`, the operation must still wait, and the new one takes its place. */
export async function enqueueOfflineOperation(
  operation: Omit<OfflineOperation, 'createdAt' | 'status'>,
  isEdit = false,
) {
  // The queue sends the operations in the order of their times, so two of them need different ones.
  lastCreatedAt = Math.max(Date.now(), lastCreatedAt + 1);
  const entry: OfflineOperation = {
    ...operation,
    createdAt: lastCreatedAt,
    status: 'pending',
  };
  await migrateLegacyEntries();
  await changeOfflineOperation(entry, (current) => {
    if (isEdit) changeableOperation(current);
    return entry;
  });
  return entry;
}

export async function getOfflineOperations(userId: string) {
  await migrateLegacyEntries();
  const matchingKeys = (await keys(outboxStore)).filter(
    (key): key is string =>
      typeof key === 'string' && key.startsWith(`nihongo:outbox:${userId}:`),
  );
  const operations = await Promise.all(
    matchingKeys.map((key) => get<OfflineOperation>(key, outboxStore)),
  );
  return operations
    .filter((operation): operation is OfflineOperation => Boolean(operation))
    .sort((left, right) => left.createdAt - right.createdAt);
}
