import { useRef } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { toast } from 'react-toastify';
import { Download, Upload } from 'lucide-react';
import { downloadBackupFn, restoreBackupFn } from '../api/trackerApi';
import Spinner from './ui/Spinner';
import { confirmDialog } from '../utils/confirmDialog';
import { getApiErrorMessage } from '../utils/apiError';

function saveFile(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  // Give the browser time to start the download before the URL is released.
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function BackupCard() {
  const { t } = useTranslation('admin');
  const queryClient = useQueryClient();
  const fileInput = useRef<HTMLInputElement>(null);

  const download = useMutation({
    mutationFn: downloadBackupFn,
    onSuccess: (blob) => {
      const date = new Date().toISOString().slice(0, 10);
      saveFile(blob, `nihongotracker-backup-${date}.jsonl.gz`);
      toast.success(t('backup.downloaded'));
    },
    onError: (error) => toast.error(getApiErrorMessage(error)),
  });

  const restore = useMutation({
    mutationFn: restoreBackupFn,
    onSuccess: (summary) => {
      queryClient.invalidateQueries();
      toast.success(t('backup.restored', { documents: summary.documents }));
    },
    onError: (error) => toast.error(getApiErrorMessage(error)),
  });

  const pickFile = async (file: File | undefined) => {
    if (fileInput.current) fileInput.current.value = '';
    if (!file) return;
    const confirmed = await confirmDialog(
      t('backup.confirmMessage', { file: file.name }),
      {
        title: t('backup.confirmTitle'),
        confirmLabel: t('backup.confirm'),
        destructive: true,
      }
    );
    if (confirmed) restore.mutate(file);
  };

  const busy = download.isPending || restore.isPending;

  return (
    <div className="card surface">
      <div className="card-body">
        <h3 className="card-title">{t('backup.title')}</h3>
        <p className="text-sm text-base-content/70">
          {t('backup.description')}
        </p>
        <div className="mt-2 flex flex-wrap gap-3">
          <button
            type="button"
            className="btn btn-primary"
            disabled={busy}
            onClick={() => download.mutate()}
          >
            {download.isPending ? (
              <Spinner size="sm" />
            ) : (
              <Download className="h-4 w-4" />
            )}
            {t('backup.download')}
          </button>
          <button
            type="button"
            className="btn btn-error btn-outline"
            disabled={busy}
            onClick={() => fileInput.current?.click()}
          >
            {restore.isPending ? (
              <Spinner size="sm" />
            ) : (
              <Upload className="h-4 w-4" />
            )}
            {t('backup.restore')}
          </button>
          <input
            ref={fileInput}
            type="file"
            accept=".gz,.jsonl,application/gzip"
            className="hidden"
            onChange={(event) => pickFile(event.target.files?.[0])}
          />
        </div>
      </div>
    </div>
  );
}
