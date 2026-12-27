import { useMutation } from '@tanstack/react-query';
import { FolderOpen } from 'lucide-react';
import { toast } from 'react-toastify';
import { pickProgramFn } from '../../api/programsApi';
import { getApiErrorMessage } from '../../utils/apiError';
import Button from '../ui/Button';

/** The path of a program file, typed or chosen in the dialog of the system. */
export default function ProgramFileInput({ id, value, placeholder, canPick, onChange }: {
  id: string;
  value: string;
  placeholder: string;
  canPick: boolean;
  onChange: (path: string) => void;
}) {
  const pick = useMutation({
    mutationFn: pickProgramFn,
    onSuccess: (path) => {
      if (path) onChange(path);
    },
    onError: (error) => toast.error(getApiErrorMessage(error)),
  });
  return (
    <div className="join w-full">
      <input
        id={id}
        className="input join-item w-full focus:input-primary"
        value={value}
        placeholder={placeholder}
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
  );
}
