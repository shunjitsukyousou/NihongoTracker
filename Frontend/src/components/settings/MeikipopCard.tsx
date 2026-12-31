import { useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { BookOpenText } from 'lucide-react';
import { toast } from 'react-toastify';
import { setMeikipopFn } from '../../api/programsApi';
import { useProgramStatus } from '../../hooks/useProgramStatus';
import { getApiErrorMessage } from '../../utils/apiError';
import ProgramFileInput from '../programs/ProgramFileInput';
import Button from '../ui/Button';
import Field from '../ui/Field';

/** The path of meikipop, which starts with the games that have it on. It works without a restart. */
export default function MeikipopCard() {
  const status = useProgramStatus();
  const queryClient = useQueryClient();
  const [typed, setTyped] = useState<string | null>(null);
  const save = useMutation({
    mutationFn: setMeikipopFn,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['programs', 'status'] });
      setTyped(null);
      toast.success('Saved');
    },
  });
  if (!status) return null;
  const path = typed ?? status.meikipop ?? '';
  const submit = (event: FormEvent) => {
    event.preventDefault();
    save.mutate(path);
  };

  return (
    <section className="card surface" aria-labelledby="meikipop">
      <form noValidate className="card-body gap-4" onSubmit={submit}>
        <div>
          <h2 id="meikipop" className="card-title">
            <BookOpenText className="size-5 text-primary" />
            meikipop
          </h2>
          <p className="text-sm text-base-content/70">
            Launch opens it with each program that has "Start meikipop too" on. It stays open when the game closes.
            To count characters, turn on "Send to NihongoTracker" in the Games settings of meikipop.
          </p>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
          <div className="flex-1">
            <Field label="Path of meikipop" error={save.error ? getApiErrorMessage(save.error) : undefined}>
              {(id) => (
                <ProgramFileInput
                  id={id}
                  value={path}
                  placeholder={'C:\\Programs\\meikipop\\meikipop.exe'}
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
