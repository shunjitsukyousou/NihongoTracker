import { useMutation } from '@tanstack/react-query';
import { FolderOpen } from 'lucide-react';
import { toast } from 'react-toastify';
import { pickFolderFn } from '../../api/programsApi';
import { getApiErrorMessage } from '../../utils/apiError';
import Button from '../ui/Button';
import Field from '../ui/Field';

/** The path of a folder, typed or chosen in the dialog of the system. */
export default function FolderField({ label, hint, value, canPick, onChange }: {
  label: string;
  hint: string;
  value: string;
  canPick: boolean;
  onChange: (folder: string) => void;
}) {
  const pick = useMutation({
    mutationFn: pickFolderFn,
    onSuccess: (folder) => {
      if (folder) onChange(folder);
    },
    onError: (error) => toast.error(getApiErrorMessage(error)),
  });
  return (
    <Field label={label} hint={hint}>
      {(id) => (
        <div className="join w-full">
          <input
            id={id}
            className="input join-item w-full focus:input-primary"
            value={value}
            spellCheck={false}
            onChange={(event) => onChange(event.target.value)}
          />
          {canPick && (
            <Button className="join-item" appearance="outline" loading={pick.isPending} onClick={() => pick.mutate()}>
              <FolderOpen className="size-4" />
              Browse
            </Button>
          )}
        </div>
      )}
    </Field>
  );
}
