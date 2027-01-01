import { useMutation } from '@tanstack/react-query';
import { FilePlus } from 'lucide-react';
import { toast } from 'react-toastify';
import { pickFilesFn } from '../../api/programsApi';
import { getApiErrorMessage } from '../../utils/apiError';
import Button from '../ui/Button';
import Field from '../ui/Field';

/** The paths of some files, typed on a line each or chosen in the dialog of the system. */
export default function FilesField({ label, hint, value, canPick, onChange }: {
  label: string;
  hint: string;
  value: string[];
  canPick: boolean;
  onChange: (files: string[]) => void;
}) {
  const pick = useMutation({
    mutationFn: pickFilesFn,
    onSuccess: (files) => {
      const old = value.filter((file) => file.trim());
      const added = files.filter((file) => !old.includes(file));
      if (added.length > 0) onChange([...old, ...added]);
    },
    onError: (error) => toast.error(getApiErrorMessage(error)),
  });
  return (
    <Field label={label} hint={hint}>
      {(id) => (
        <div className="space-y-2">
          <textarea
            id={id}
            className="textarea w-full focus:input-primary"
            rows={Math.min(Math.max(value.length, 2), 6)}
            wrap="off"
            value={value.join('\n')}
            spellCheck={false}
            onChange={(event) => onChange(event.target.value ? event.target.value.split('\n') : [])}
          />
          {canPick && (
            <Button size="sm" appearance="outline" loading={pick.isPending} onClick={() => pick.mutate()}>
              <FilePlus className="size-4" />
              Add files
            </Button>
          )}
        </div>
      )}
    </Field>
  );
}
