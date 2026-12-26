import { useRef, type ChangeEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { toast } from 'react-toastify';
import { DatabaseBackup, Download, Trash2, Upload } from 'lucide-react';
import Spinner from '../ui/Spinner';
import { deleteSavedBackupFn, downloadBackupFn, getSavedBackupsFn, restoreBackupFn, restoreSavedBackupFn, type SavedBackup } from '../../api/trackerApi';
import { confirmDialog } from '../../utils/confirmDialog';
import { getApiErrorMessage } from '../../utils/apiError';
import { downloadFile } from '../../utils/downloadFile';
import { backupDayText, backupMomentText } from '../../utils/savedBackups';
import { usePhoneAccess } from '../../hooks/usePhoneAccess';
import { useTimezone } from '../../hooks/useTimezone';
import QueryError from '../ui/QueryError';
import { buttonClass } from '../ui/buttons';
import BackupCopy from './BackupCopy';

const sizeText = (bytes: number) => `${Math.max(bytes / 1024 / 1024, 0.1).toFixed(1)} MB`;

const kindText = {
  weekly: 'Weekly',
  update: 'Before an update, without images',
  change: 'Before a change of many logs, without images',
};

/** Backup download and restore. The server allows both only from this computer. */
export default function BackupSection() {
  const { data: computer } = usePhoneAccess();
  const queryClient = useQueryClient();
  const { timezone } = useTimezone();
  const fileInput = useRef<HTMLInputElement>(null);

  const download = useMutation({
    mutationFn: downloadBackupFn,
    onSuccess: (data) => {
      downloadFile(data, `nihongotracker-backup-${new Date().toISOString().split('T')[0]}.ntbackup`);
      toast.success('Backup downloaded');
    },
    onError: (error) => toast.error(getApiErrorMessage(error)),
  });

  const restore = useMutation({
    mutationFn: restoreBackupFn,
    // All data changed, so the app starts again with the restored data.
    onSuccess: () => window.location.reload(),
    onError: (error) => toast.error(getApiErrorMessage(error)),
  });

  const saved = useQuery({ queryKey: ['savedBackups'], queryFn: getSavedBackupsFn, enabled: !!computer });

  const restoreSaved = useMutation({
    mutationFn: restoreSavedBackupFn,
    onSuccess: () => window.location.reload(),
    onError: (error) => {
      toast.error(getApiErrorMessage(error));
      void saved.refetch();
    },
  });

  const deleteSaved = useMutation({
    mutationFn: deleteSavedBackupFn,
    onSuccess: () => toast.success('Backup deleted'),
    onError: (error) => toast.error(getApiErrorMessage(error)),
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: ['weeklyBackup'] });
      return saved.refetch();
    },
  });

  const busy = download.isPending || restore.isPending || restoreSaved.isPending || deleteSaved.isPending;

  const momentText = (backup: SavedBackup) => backupMomentText(backup, timezone);

  const confirmRestore = (from: string) =>
    confirmDialog(`Replace all your logs, settings, and images with ${from}? A copy of the current data stays in the data folder as nihongotracker-before-restore.db.`, {
      destructive: true,
      confirmLabel: 'Replace my data',
    });

  const chooseSaved = async (backup: SavedBackup) => {
    if (await confirmRestore(`the backup of ${momentText(backup)}`)) restoreSaved.mutate(backup.name);
  };

  const confirmDelete = async (backup: SavedBackup) => {
    const newest = saved.data?.find((other) => other.kind === 'weekly');
    const next = backup === newest ? ' The app then makes a new weekly backup when one is due.' : '';
    const message = `Delete the backup of ${momentText(backup)}? You cannot undo this.${next}`;
    if (await confirmDialog(message, { destructive: true, confirmLabel: 'Delete backup' })) deleteSaved.mutate(backup.name);
  };

  const chooseFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (await confirmRestore(`the backup "${file.name}"`)) restore.mutate(file);
  };

  if (!computer) return null;
  return (
    <div>
      <div className="divider"></div>
      <h3 className="font-semibold mb-1 text-base-content flex items-center gap-2">
        <DatabaseBackup className="h-4 w-4 text-primary" />
        Backup
      </h3>
      <div className="flex flex-col gap-2 sm:flex-row">
        <button
          type="button"
          className="btn btn-primary btn-outline flex-1"
          disabled={busy}
          onClick={() => download.mutate()}
        >
          {download.isPending ? (
            <>
              <Spinner size="sm" />
              Preparing backup...
            </>
          ) : (
            <>
              <Download className="h-5 w-5" />
              Download backup
            </>
          )}
        </button>
        <button
          type="button"
          className="btn btn-outline flex-1"
          disabled={busy}
          onClick={() => fileInput.current?.click()}
        >
          {restore.isPending ? (
            <>
              <Spinner size="sm" />
              Restoring...
            </>
          ) : (
            <>
              <Upload className="h-5 w-5" />
              Restore from backup
            </>
          )}
        </button>
        <input
          ref={fileInput}
          type="file"
          accept=".ntbackup,.db"
          className="hidden"
          aria-label="Restore from backup"
          onChange={chooseFile}
        />
      </div>
      <section aria-labelledby="saved-backups" className="mt-4">
        <h4 id="saved-backups" className="text-sm font-semibold">Automatic backups</h4>
        {saved.isError ? (
          <QueryError error={saved.error} onRetry={() => void saved.refetch()} retrying={saved.isFetching} />
        ) : saved.data?.length === 0 ? (
          <p className="mt-1 text-sm text-base-content/70">None yet. The app makes one each week and keeps the newest four.</p>
        ) : (
          <ul className="mt-1 divide-y divide-base-300">
            {saved.data?.map((backup) => (
              <li key={backup.name} className="flex flex-wrap items-center gap-2 py-2">
                <div className="min-w-0 flex-1 basis-48">
                  <p className="text-sm">{momentText(backup)}</p>
                  <p className="text-xs text-base-content/70">
                    {kindText[backup.kind]}, {sizeText(backup.bytes)}
                  </p>
                </div>
                <div className="flex shrink-0 flex-wrap items-center justify-end gap-2">
                  <Link
                    to={`/bring-back?backup=${encodeURIComponent(backup.name)}`}
                    className={buttonClass({ appearance: 'ghost', size: 'sm' })}
                    aria-label={`Choose items from the backup of ${momentText(backup)}`}
                  >
                    Choose items
                  </Link>
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    aria-label={`Restore the backup of ${momentText(backup)}`}
                    disabled={busy}
                    onClick={() => void chooseSaved(backup)}
                  >
                    {restoreSaved.isPending && restoreSaved.variables === backup.name && <Spinner size="sm" />}
                    Restore
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm btn-square text-error"
                    aria-label={`Delete the backup of ${momentText(backup)}`}
                    disabled={busy}
                    onClick={() => void confirmDelete(backup)}
                  >
                    {deleteSaved.isPending && deleteSaved.variables === backup.name ? (
                      <Spinner size="sm" />
                    ) : (
                      <Trash2 className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
      <BackupCopy dayText={backupDayText} />
    </div>
  );
}
