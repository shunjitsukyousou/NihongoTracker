import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'react-toastify';
import { RefreshCw, Unplug } from 'lucide-react';
import Field from '../ui/Field';
import Spinner from '../ui/Spinner';
import {
  connectSyncFn,
  disconnectSyncFn,
  getSyncStatusFn,
  runSyncFn,
  type ISyncStatus,
} from '../../api/syncApi';
import { confirmDialog } from '../../utils/confirmDialog';
import { usePhoneAccess } from '../../hooks/usePhoneAccess';
import { getApiErrorMessage } from '../../utils/apiError';
import { formatRelativeDateInTimezone } from '../../utils/timezone';
import { plural } from '../../utils/plural';

const QUERY_KEY = ['syncStatus'];

/** Sync with the other computers through a private GitHub repository. Only the computer has it. */
export default function SyncSection() {
  const queryClient = useQueryClient();
  const [repository, setRepository] = useState('');
  const [token, setToken] = useState('');
  const [errors, setErrors] = useState<{ repository?: string; token?: string }>(
    {},
  );
  const { data: computer } = usePhoneAccess();
  const { data: status } = useQuery({
    queryKey: QUERY_KEY,
    queryFn: getSyncStatusFn,
    enabled: Boolean(computer),
    // The sync of the day runs in the background.
    refetchInterval: 30_000,
  });

  // A sync can bring logs and settings of the other computers, so all screens read again.
  const done = (next: ISyncStatus) => {
    queryClient.setQueryData(QUERY_KEY, next);
    void queryClient.invalidateQueries({
      predicate: (query) => query.queryKey[0] !== QUERY_KEY[0],
    });
  };
  const onError = (error: unknown) => {
    toast.error(getApiErrorMessage(error));
    void queryClient.invalidateQueries({ queryKey: QUERY_KEY });
  };
  const connect = useMutation({
    mutationFn: connectSyncFn,
    onSuccess: (next) => {
      setToken('');
      done(next);
      toast.success('Sync connected');
    },
    onError,
  });
  const run = useMutation({ mutationFn: runSyncFn, onSuccess: done, onError });
  const disconnect = useMutation({
    mutationFn: disconnectSyncFn,
    onSuccess: (next) => queryClient.setQueryData(QUERY_KEY, next),
    onError,
  });

  if (!status) return null;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const name = repository.trim() || status.repository || '';
    const next = {
      repository: name ? undefined : 'Enter the repository as owner/name.',
      token: token.trim() ? undefined : 'Enter a token.',
    };
    setErrors(next);
    if (next.repository || next.token) return;
    connect.mutate({ repository: name, token: token.trim() });
  };

  const stop = async () => {
    const confirmed = await confirmDialog('Stop the sync on this computer? The app forgets the token. Your changes stay here and go to GitHub when you connect the same repository again.', {
      confirmLabel: 'Disconnect',
    });
    if (confirmed) disconnect.mutate();
  };

  const busy = connect.isPending || run.isPending || disconnect.isPending;

  return (
    <>
      <div className="divider"></div>
      <div>
        <h3 className="font-semibold mb-1 text-base-content flex items-center gap-2">
          <RefreshCw className="h-4 w-4 text-primary" />
          Sync between computers
        </h3>
        {status.connected ? (
          <div className="flex flex-col gap-3">
            <p className="text-sm text-base-content/70">
              {`Connected to ${status.repository ?? ''}`}
              {' · '}
              {status.lastSyncAt
                ? `last sync ${formatRelativeDateInTimezone(status.lastSyncAt)}`
                : 'not synced yet'}
              {status.pending > 0 && (
                <>
                  {' · '}
                  {`${status.pending} ${plural(status.pending, 'change waits', 'changes wait')}`}
                </>
              )}
            </p>
            <p className="text-sm text-base-content/70">Syncs by itself once a day.</p>
            {status.lastError && (
              <div
                role="alert"
                className="alert alert-error alert-soft text-sm"
              >
                {status.lastError}
              </div>
            )}
            <div className="flex flex-col gap-2 sm:flex-row">
              <button
                type="button"
                className="btn btn-primary btn-outline flex-1"
                disabled={busy}
                onClick={() => run.mutate()}
              >
                {run.isPending || status.syncing ? (
                  <>
                    <Spinner size="sm" />
                    Syncing...
                  </>
                ) : (
                  <>
                    <RefreshCw className="h-5 w-5" />
                    Sync now
                  </>
                )}
              </button>
              <button
                type="button"
                className="btn btn-outline flex-1"
                disabled={busy}
                onClick={stop}
              >
                <Unplug className="h-5 w-5" />
                Disconnect
              </button>
            </div>
          </div>
        ) : (
          <form className="flex flex-col gap-1" onSubmit={submit} noValidate>
            <p className="text-sm text-base-content/70">
              Make a private GitHub repository for the sync and a fine-grained token with read and write access to its Contents. Use the same repository on each computer. The phone syncs through the computer that it is paired with.
            </p>
            <Field label="Repository" error={errors.repository}>
              {(id) => (
                <input
                  id={id}
                  className="input w-full focus:input-primary"
                  placeholder={
                    status.repository ?? 'username/nihongotracker-data'
                  }
                  value={repository}
                  onChange={(event) => setRepository(event.target.value)}
                  autoComplete="off"
                />
              )}
            </Field>
            <Field label="Token" error={errors.token}>
              {(id) => (
                <input
                  id={id}
                  type="password"
                  className="input w-full focus:input-primary"
                  placeholder="github_pat_..."
                  value={token}
                  onChange={(event) => setToken(event.target.value)}
                  autoComplete="off"
                />
              )}
            </Field>
            <button
              type="submit"
              className="btn btn-primary mt-2"
              disabled={connect.isPending}
            >
              {connect.isPending ? (
                <>
                  <Spinner size="sm" />
                  Connecting...
                </>
              ) : (
                'Connect'
              )}
            </button>
          </form>
        )}
      </div>
    </>
  );
}
