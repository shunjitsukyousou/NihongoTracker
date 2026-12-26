import { useState, type FormEvent } from 'react';
import { useMutation } from '@tanstack/react-query';
import { FolderOpen, HardDrive } from 'lucide-react';
import { toast } from 'react-toastify';
import { pickBackupFolderFn } from '../../api/checkUpApi';
import { chooseDataFolderFn, type ComputerSettings } from '../../api/settingsFileApi';
import { getApiErrorMessage } from '../../utils/apiError';
import { confirmDialog } from '../../utils/confirmDialog';
import Button from '../ui/Button';
import Field from '../ui/Field';

/** The folder of the databases, the images, and the backups. The next start of the app moves them. */
export default function DataFolderCard({ folder, onSaved }: {
  folder: ComputerSettings['dataFolder'];
  onSaved: (settings: ComputerSettings) => void;
}) {
  const [typed, setTyped] = useState('');
  const [error, setError] = useState<string>();
  const choose = useMutation({
    mutationFn: chooseDataFolderFn,
    onSuccess: async ({ hasData, ...settings }) => {
      onSaved(settings);
      setError(undefined);
      if (!hasData) return setTyped('');
      const confirmed = await confirmDialog(
        `${hasData} already has data of NihongoTracker.\n\nUse that data from the next start on? Your data of now stays in ${folder.current}, and you can come back to it.`,
        { title: 'Use the data in this folder', confirmLabel: 'Use that data' },
      );
      if (confirmed) choose.mutate({ folder: hasData, use: true });
    },
    onError: (failure) => setError(getApiErrorMessage(failure)),
  });
  const pick = useMutation({
    mutationFn: pickBackupFolderFn,
    onSuccess: (path) => {
      if (path) setTyped(path);
    },
    onError: (failure) => toast.error(getApiErrorMessage(failure)),
  });
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (typed.trim()) choose.mutate({ folder: typed.trim() });
    else setError('Write the full path of a folder');
  };

  return (
    <section className="card surface" aria-labelledby="data-folder">
      <div className="card-body gap-4">
        <h2 id="data-folder" className="card-title">
          <HardDrive className="size-5 text-primary" />
          Data folder
        </h2>
        <p className="font-mono text-sm wrap-anywhere select-all">{folder.current}</p>
        {folder.problem && (
          <div role="alert" className="alert alert-error alert-soft text-sm">
            <span className="wrap-anywhere">
              {`The app could not copy your data: ${folder.problem}. Your data is still in the folder above.`}
            </span>
          </div>
        )}
        {folder.isFixed ? (
          <p className="text-sm text-base-content/70">The environment of this computer sets this folder.</p>
        ) : folder.next ? (
          <div className="surface-muted flex flex-wrap items-center gap-3 p-4">
            <p className="min-w-0 flex-1 text-sm wrap-anywhere">
              {folder.copies
                ? `The next start copies your data to ${folder.next}. A copy of the old data stays in the old folder until you delete it.`
                : `The next start uses the data in ${folder.next}.`}
            </p>
            <Button size="sm" loading={choose.isPending} onClick={() => choose.mutate({ folder: null })}>
              Stay in this folder
            </Button>
          </div>
        ) : (
          <form noValidate onSubmit={submit}>
            <Field label="Move the data to another folder" error={error}>
              {(id) => (
                <div className="flex flex-col gap-2 sm:flex-row">
                  <input
                    id={id}
                    className="input w-full focus:input-primary"
                    placeholder="D:\NihongoTracker"
                    value={typed}
                    onChange={(event) => {
                      setTyped(event.target.value);
                      setError(undefined);
                    }}
                  />
                  {folder.canPick && (
                    <Button loading={pick.isPending} onClick={() => pick.mutate()}>
                      <FolderOpen className="h-4 w-4" />
                      Browse
                    </Button>
                  )}
                  {folder.current !== folder.default && (
                    <Button appearance="ghost" onClick={() => setTyped(folder.default)}>
                      Default folder
                    </Button>
                  )}
                  <Button type="submit" variant="primary" loading={choose.isPending}>
                    Move data
                  </Button>
                </div>
              )}
            </Field>
          </form>
        )}
      </div>
    </section>
  );
}
