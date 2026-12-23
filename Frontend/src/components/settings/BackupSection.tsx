import { useRef, type ChangeEvent } from 'react';
import { useMutation } from '@tanstack/react-query';
import { toast } from 'react-toastify';
import { DatabaseBackup, Download, Upload } from 'lucide-react';
import Spinner from '../ui/Spinner';
import { downloadBackupFn, restoreBackupFn } from '../../api/trackerApi';
import { confirmDialog } from '../../utils/confirmDialog';
import { getApiErrorMessage } from '../../utils/apiError';
import { usePhoneAccess } from '../../hooks/usePhoneAccess';

/** Backup download and restore. The server allows both only from this computer. */
export default function BackupSection() {
  const { data: computer } = usePhoneAccess();
  const fileInput = useRef<HTMLInputElement>(null);

  const download = useMutation({
    mutationFn: downloadBackupFn,
    onSuccess: (data) => {
      const url = URL.createObjectURL(data);
      const link = document.createElement('a');
      link.href = url;
      link.download = `nihongotracker-backup-${new Date().toISOString().split('T')[0]}.ntbackup`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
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

  const chooseFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    const confirmed = await confirmDialog(`Replace all your logs, settings, and images with the backup "${file.name}"? A copy of the current data stays in the data folder as nihongotracker-before-restore.db.`, {
      destructive: true,
      confirmLabel: 'Replace my data',
    });
    if (confirmed) restore.mutate(file);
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
          disabled={download.isPending || restore.isPending}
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
          disabled={download.isPending || restore.isPending}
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
    </div>
  );
}
