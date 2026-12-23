import { useCallback, useEffect, useState } from 'react';
import { CloudOff, ListChecks, Pencil, RefreshCw, Trash2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { useUserDataStore } from '../store/userData';
import { isNativeApp } from '../utils/nativeRuntime';
import {
  canChangeOperation,
  changeableOperation,
  changeOfflineOperation,
  getOfflineOperations,
  offlineQueueEventName,
  type OfflineOperation,
} from '../offline/offlineStore';
import {
  retryOfflineQueue,
  syncOfflineQueue,
  refreshOfflineAccount,
} from '../offline/offlineQueue';
import { CONNECTION_EVENT, isComputerAway } from '../offline/connection';
import { prefetchPersonalData } from '../offline/prefetch';
import Modal from './ui/Modal';
import Button from './ui/Button';
import Field from './ui/Field';
import { minutesText } from '../stem/labels';
import type { WaitingExercise } from '../stem/waitingExercises';
import type { WaitingLog } from '../stem/waitingLogs';
import { createdIds, usesOneOf, type WaitingRecord } from '../stem/waitingRecords';
import { confirmDialog } from '../utils/confirmDialog';
import { plural } from '../utils/plural';
import type { ICreateLog } from '../types';
import { OFFLINE_STATUS_LABELS } from '../constants/labels';

const OFFLINE_TYPE_LABELS = {
  profile: 'Profile',
  settings: 'Customization and settings',
  log: 'Log',
  stemLog: 'STEM log',
  stemAttempt: 'STEM review',
  stemExercise: 'STEM exercise',
  stemRecord: 'STEM change',
};

const RECORD_LABELS = { topic: 'Topic', resource: 'Resource', section: 'Section', log: 'Log' };

function stemRecordText(operation: OfflineOperation) {
  const { kind, action, name } = operation.payload as unknown as WaitingRecord;
  const what = action === 'delete' ? 'delete' : action === 'change' ? 'edit' : 'new';
  return `${RECORD_LABELS[kind]} · ${name} · ${what}`;
}

function stemLogText(operation: OfflineOperation) {
  const { view } = operation.payload as unknown as WaitingLog;
  return [
    view.resource?.title,
    view.sectionNames.join(', '),
    view.minutes && minutesText(view.minutes),
    view.exercises.length && `${view.exercises.length} ${plural(view.exercises.length, 'exercise', 'exercises')}`,
  ].filter(Boolean).join(' · ');
}

function stemExerciseText(operation: OfflineOperation) {
  const { name, change } = operation.payload as unknown as WaitingExercise;
  const texts = [
    change.retired !== undefined && (change.retired ? 'retire' : 'return to reviews'),
    change.note !== undefined && (change.note ? `note: ${change.note}` : 'delete the note'),
  ];
  return `${name} · ${texts.filter(Boolean).join(', ')}`;
}

const OFFLINE_UNIT_LABELS = {
  episodes: 'Episodes',
  pages: 'Pages',
  chars: 'Characters',
  time: 'Minutes',
  volume: 'Volume',
};

export default function OfflineSyncStatus() {
  const queryClient = useQueryClient();
  const userId = useUserDataStore((state) => state.user?._id);
  const [operations, setOperations] = useState<OfflineOperation[]>([]);
  const [online, setOnline] = useState(navigator.onLine && !isComputerAway());
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<OfflineOperation>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const refresh = useCallback(async () => {
    const entries = userId ? await getOfflineOperations(userId) : [];
    if (userId === useUserDataStore.getState().user?._id)
      setOperations(entries);
  }, [userId]);

  useEffect(() => {
    if (!isNativeApp()) return;
    setOperations([]);
    setEditing(undefined);
    setOpen(false);
    const run = () => {
      if (document.visibilityState !== 'visible') return;
      void syncOfflineQueue()
        .then(() => prefetchPersonalData())
        .catch(() => undefined);
    };
    const showState = () => setOnline(navigator.onLine && !isComputerAway());
    const onOnline = () => {
      showState();
      run();
    };
    const onChange = () => {
      void refresh().catch(() => undefined);
    };
    void refresh().catch(() => undefined);
    run();
    const interval = window.setInterval(run, 30000);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', showState);
    window.addEventListener(CONNECTION_EVENT, showState);
    window.addEventListener(offlineQueueEventName(), onChange);
    document.addEventListener('visibilitychange', run);
    return () => {
      clearInterval(interval);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', showState);
      window.removeEventListener(CONNECTION_EVENT, showState);
      window.removeEventListener(offlineQueueEventName(), onChange);
      document.removeEventListener('visibilitychange', run);
    };
  }, [refresh]);

  const perform = async (action: () => Promise<unknown>) => {
    setBusy(true);
    setError('');
    try {
      await action();
      await refreshOfflineAccount();
      await refresh();
      await queryClient.invalidateQueries();
    } catch (failure) {
      setError(
        failure instanceof Error ? failure.message : 'Needs attention',
      );
    } finally {
      setBusy(false);
    }
  };

  const discard = async (operation: OfflineOperation) => {
    // Without the new record, the computer would reject these changes.
    const own = createdIds(operation);
    const users = operations.filter((other) => other.id !== operation.id && usesOneOf(other, own));
    if (users.length) {
      const message = `This also discards ${users.length} ${plural(users.length, 'change', 'changes')} that ${plural(users.length, 'uses', 'use')} it.`;
      if (!(await confirmDialog(message, { title: 'Discard this change?', confirmLabel: 'Discard', destructive: true }))) return;
    }
    await perform(async () => {
      for (const other of [...users.reverse(), operation])
        await changeOfflineOperation(other, (current) => {
          changeableOperation(current);
          return undefined;
        });
      await syncOfflineQueue();
    });
  };

  if (!isNativeApp() || !userId) return null;
  const failed = operations.some((operation) => operation.status === 'failed');

  return (
    <>
      {(!online || operations.length > 0) && (
        <aside
          className="fixed bottom-24 right-3 z-40 max-w-[calc(100vw-1.5rem)]"
          aria-live="polite"
          data-offline-status
        >
          <Button size="sm" onClick={() => setOpen(true)}>
            {online ? (
              <ListChecks className="h-4 w-4" />
            ) : (
              <CloudOff className="h-4 w-4" />
            )}
            {failed ? 'Review changes' : online ? `Pending: ${operations.length}` : `Offline: ${operations.length} pending`}
          </Button>
        </aside>
      )}
      <Modal
        open={open}
        onClose={() => {
          setOpen(false);
          setEditing(undefined);
        }}
        title="Pending changes"
      >
        <p className="text-sm text-base-content/70">
          Changes are saved on this phone and sent when it reaches your computer again. XP is confirmed after syncing.
        </p>
        {error && (
          <p className="text-error mt-3" role="alert">
            {error}
          </p>
        )}
        {operations.length === 0 && (
          <p className="py-6">No changes are pending. You can browse data saved on this phone.</p>
        )}
        <div className="space-y-3 mt-4">
          {operations.map((operation) => (
            <div key={operation.id} className="surface-muted p-3 space-y-2">
              <div className="flex justify-between gap-2">
                <span className="font-semibold">
                  {OFFLINE_TYPE_LABELS[operation.type]}
                </span>
                <span
                  className={
                    operation.status === 'failed'
                      ? 'badge badge-error badge-sm'
                      : 'badge badge-warning badge-sm'
                  }
                >
                  {OFFLINE_STATUS_LABELS[operation.status]}
                </span>
              </div>
              <p className="text-sm break-words">
                {operation.type === 'log'
                  ? (operation.payload.log as ICreateLog).description
                  : operation.type === 'stemLog'
                  ? stemLogText(operation)
                  : operation.type === 'stemAttempt'
                  ? `${operation.payload.name}${operation.payload.isUndone ? ' (undone)' : ''}`
                  : operation.type === 'stemRecord'
                  ? stemRecordText(operation)
                  : operation.type === 'stemExercise'
                  ? stemExerciseText(operation)
                  : String(
                      operation.payload.username ??
                        operation.payload.key ??
                        '',
                    )}
              </p>
              {operation.error && (
                <p className="text-sm text-error">{operation.error}</p>
              )}
              {!canChangeOperation(operation) && (
                <p className="text-xs text-base-content/70">
                  Retry this request before editing or discarding it. The server may have received it.
                </p>
              )}
              <div className="flex flex-wrap gap-2">
                {canChangeOperation(operation) && operation.type === 'stemLog' && (
                  <Link
                    to={`/stem/log?waiting=${operation.id}`}
                    className="btn btn-ghost btn-sm"
                    onClick={() => setOpen(false)}
                  >
                    <Pencil className="h-4 w-4" />
                    Edit log
                  </Link>
                )}
                {canChangeOperation(operation) && operation.type === 'log' && (
                  <Button
                    appearance="ghost"
                    size="sm"
                    disabled={busy}
                    onClick={() => setEditing(operation)}
                  >
                    <Pencil className="h-4 w-4" />
                    Edit log
                  </Button>
                )}
                {canChangeOperation(operation) && (
                  <Button
                    variant="error"
                    appearance="outline"
                    size="sm"
                    disabled={busy}
                    onClick={() => void discard(operation)}
                  >
                    <Trash2 className="h-4 w-4" />
                    {operation.payload.action === 'delete' ? 'Undo' : 'Discard'}
                  </Button>
                )}
              </div>
            </div>
          ))}
        </div>
        <div className="modal-action">
          <Link
            to="/settings"
            className="btn btn-ghost btn-sm"
            onClick={() => setOpen(false)}
          >
            Settings
          </Link>
          <Button
            variant="primary"
            size="sm"
            disabled={!navigator.onLine || !operations.length}
            loading={busy}
            onClick={() => void perform(retryOfflineQueue)}
          >
            <RefreshCw className="h-4 w-4" />
            Retry
          </Button>
        </div>
      </Modal>
      <Modal
        open={Boolean(editing)}
        onClose={() => setEditing(undefined)}
        title="Edit log"
      >
        {editing && (
          <form
            key={editing.id}
            onSubmit={(event) => {
              event.preventDefault();
              const form = new FormData(event.currentTarget);
              const log = {
                ...(editing.payload.log as ICreateLog),
                description: String(form.get('description') ?? ''),
              };
              for (const name of [
                'episodes',
                'pages',
                'chars',
                'time',
                'volume',
              ] as const) {
                const value = form.get(name);
                if (value !== null)
                  log[name] = value === '' ? undefined : Number(value);
              }
              void perform(async () => {
                await changeOfflineOperation(editing, (current) => ({
                  ...changeableOperation(current),
                  payload: { ...editing.payload, log },
                  status: 'pending',
                  attempted: false,
                  error: undefined,
                }));
                setEditing(undefined);
                await syncOfflineQueue();
              });
            }}
          >
            <Field label="Description">
              {(id) => (
                <textarea
                  id={id}
                  name="description"
                  className="textarea w-full focus:textarea-primary"
                  rows={3}
                  defaultValue={(editing.payload.log as ICreateLog).description}
                />
              )}
            </Field>
            {(['episodes', 'pages', 'chars', 'time', 'volume'] as const)
              .filter(
                (name) =>
                  (editing.payload.log as ICreateLog)[name] !== undefined,
              )
              .map((name) => (
                <Field key={name} label={OFFLINE_UNIT_LABELS[name]}>
                  {(id) => (
                    <input
                      id={id}
                      name={name}
                      type="number"
                      min="0"
                      step={name === 'time' ? 'any' : '1'}
                      required
                      className="input w-full focus:input-primary"
                      defaultValue={(editing.payload.log as ICreateLog)[name]}
                    />
                  )}
                </Field>
              ))}
            <div className="modal-action">
              <Button variant="primary" type="submit" loading={busy}>
                Save
              </Button>
            </div>
          </form>
        )}
      </Modal>
    </>
  );
}
