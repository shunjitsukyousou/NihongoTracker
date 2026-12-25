import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FolderOpen } from 'lucide-react';
import { toast } from 'react-toastify';
import { getWeeklyBackupFn, pickBackupFolderFn, setBackupFolderFn } from '../../api/checkUpApi';
import { getApiErrorMessage } from '../../utils/apiError';
import { checkBackupCopy } from '../../utils/checkUp';
import Button from '../ui/Button';
import Field from '../ui/Field';

/** The folder for the copies of the weekly backups. */
export default function BackupCopy({ dayText }: { dayText: (day: string) => string }) {
  const queryClient = useQueryClient();
  const { data: status } = useQuery({ queryKey: ['weeklyBackup'], queryFn: getWeeklyBackupFn });
  // Null means that the owner did not change the text.
  const [typed, setTyped] = useState<string | null>(null);
  const [error, setError] = useState<string>();

  const save = useMutation({
    mutationFn: setBackupFolderFn,
    onSuccess: (saved, folder) => {
      queryClient.setQueryData(['weeklyBackup'], saved);
      void queryClient.invalidateQueries({ queryKey: ['notifications'] });
      setTyped(null);
      setError(undefined);
      if (saved.copy?.problem) toast.error(saved.copy.problem);
      else toast.success(folder ? 'Folder for the copies saved' : 'The app makes no more copies');
    },
    onError: (failure) => setError(getApiErrorMessage(failure)),
  });
  const pick = useMutation({
    mutationFn: pickBackupFolderFn,
    onSuccess: (path) => {
      if (path) save.mutate(path);
    },
    onError: (failure) => toast.error(getApiErrorMessage(failure)),
  });

  if (!status) return null;
  const { copy } = status;
  const check = checkBackupCopy(copy, dayText);
  const folder = typed ?? copy?.folder ?? '';
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (folder.trim()) save.mutate(folder.trim());
    else setError('Write the full path of a folder');
  };

  return (
    <form className="mt-4" onSubmit={submit}>
      <Field
        label="Copy the weekly backup to another drive"
        hint={copy && <span className={check.state === 'problem' ? 'text-error' : undefined}>{check.text}</span>}
        error={error}
      >
        {(id) => (
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              id={id}
              className="input w-full focus:input-primary"
              placeholder="E:\\Backups"
              value={folder}
              onChange={(event) => {
                setTyped(event.target.value);
                setError(undefined);
              }}
            />
            {status.canPickFolder && (
              <Button loading={pick.isPending} disabled={save.isPending} onClick={() => pick.mutate()}>
                <FolderOpen className="h-4 w-4" />
                Browse
              </Button>
            )}
            <Button type="submit" variant="primary" loading={save.isPending}>
              Save folder
            </Button>
            {copy && (
              <Button appearance="ghost" disabled={save.isPending} onClick={() => save.mutate(null)}>
                Stop copies
              </Button>
            )}
          </div>
        )}
      </Field>
    </form>
  );
}
