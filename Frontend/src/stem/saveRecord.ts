import { queueOfflineMutation, syncOfflineQueue } from '../offline/offlineQueue';
import { changeOfflineOperation, getOfflineOperations } from '../offline/offlineStore';
import { useUserDataStore } from '../store/userData';
import { newOperationId } from '../utils/operationId';
import { showUndo } from './undoDelete';
import { discardRejected } from './waitingExercises';
import { createdIds, type WaitingRecord } from './waitingRecords';

/** The new record that the computer rejected. The user can repair or delete it on the phone. */
async function rejectedCreate(id: string) {
  const userId = useUserDataStore.getState().user?._id;
  if (!userId) return undefined;
  const operations = await getOfflineOperations(userId);
  return operations.find((operation) => operation.status === 'failed' && operation.payload.action === 'create' && createdIds(operation).includes(id));
}

/**
 * Saves a change of a record on the phone, then sends it. `show` gives the answer while the change
 * waits for the computer. A rejection arrives as an error, and the change does not stay.
 */
export async function saveRecord<T>(record: WaitingRecord, show: () => Promise<T>): Promise<T> {
  const rejected = record.action === 'change' || record.action === 'delete' ? await rejectedCreate(record.id) : undefined;
  if (rejected) {
    await changeOfflineOperation(rejected, (current) =>
      current && record.action === 'change'
        ? {
            ...current,
            payload: { ...current.payload, name: record.name, body: { ...(current.payload.body as object), ...record.body } },
            status: 'pending',
            error: undefined,
          }
        : undefined,
    );
    await syncOfflineQueue();
    return show();
  }
  const id = newOperationId();
  try {
    return await queueOfflineMutation<T>(
      'stemRecord',
      { ...record },
      () => {
        if (record.action === 'delete') showUndo(id, record.name);
        return show();
      },
      id,
    );
  } catch (error) {
    await discardRejected(id);
    throw error;
  }
}
