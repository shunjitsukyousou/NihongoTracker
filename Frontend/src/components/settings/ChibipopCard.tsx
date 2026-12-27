import { useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { BookOpenText } from 'lucide-react';
import { toast } from 'react-toastify';
import { setChibipopFn } from '../../api/programsApi';
import { useProgramStatus } from '../../hooks/useProgramStatus';
import { getApiErrorMessage } from '../../utils/apiError';
import ProgramFileInput from '../programs/ProgramFileInput';
import Button from '../ui/Button';
import Field from '../ui/Field';

/** The path of chibipop, which starts with the games that have it on. It works without a restart. */
export default function ChibipopCard() {
  const status = useProgramStatus();
  const queryClient = useQueryClient();
  const [typed, setTyped] = useState<string | null>(null);
  const save = useMutation({
    mutationFn: setChibipopFn,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['programs', 'status'] });
      setTyped(null);
      toast.success('Saved');
    },
  });
  if (!status) return null;
  const path = typed ?? status.chibipop ?? '';
  const submit = (event: FormEvent) => {
    event.preventDefault();
    save.mutate(path);
  };

  return (
    <section className="card surface" aria-labelledby="chibipop">
      <form noValidate className="card-body gap-4" onSubmit={submit}>
        <div>
          <h2 id="chibipop" className="card-title">
            <BookOpenText className="size-5 text-primary" />
            chibipop
          </h2>
          <p className="text-sm text-base-content/70">
            Launch opens it with each program that has "Start chibipop too" on. It stays open when the game closes.
          </p>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
          <div className="flex-1">
            <Field label="Path of chibipop" error={save.error ? getApiErrorMessage(save.error) : undefined}>
              {(id) => (
                <ProgramFileInput
                  id={id}
                  value={path}
                  placeholder={'C:\\Programs\\chibipop\\chibipop.exe'}
                  canPick={status.canPick}
                  onChange={(next) => {
                    setTyped(next);
                    save.reset();
                  }}
                />
              )}
            </Field>
          </div>
          <Button type="submit" variant="primary" loading={save.isPending}>
            Save path
          </Button>
        </div>
      </form>
    </section>
  );
}
