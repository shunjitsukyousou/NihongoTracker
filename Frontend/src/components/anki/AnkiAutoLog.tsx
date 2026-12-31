import { useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { CalendarClock } from 'lucide-react';
import { toast } from 'react-toastify';
import { setAnkiAutoLogFn, type IAnkiAutoLog } from '../../api/ankiApi';
import { setAnkiProgramFn, type IProgramStatus } from '../../api/programsApi';
import { useDateFormatting } from '../../hooks/useDateFormatting';
import { useProgramStatus } from '../../hooks/useProgramStatus';
import { getApiErrorMessage } from '../../utils/apiError';
import ProgramFileInput from '../programs/ProgramFileInput';
import Button from '../ui/Button';
import Field from '../ui/Field';

/** The choices of the log that the app makes before the day ends. The phone does not see the ones of the computer. */
export default function AnkiAutoLog({ autoLog }: { autoLog: IAnkiAutoLog }) {
  const queryClient = useQueryClient();
  const { formatTime } = useDateFormatting();
  const status = useProgramStatus();
  const update = useMutation({
    mutationFn: setAnkiAutoLogFn,
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['anki'] }),
    onError: (error) => toast.error(getApiErrorMessage(error)),
  });

  return (
    <section className="card surface" aria-labelledby="anki-auto-log">
      <div className="card-body gap-4">
        <h2 id="anki-auto-log" className="card-title text-base">
          <CalendarClock className="size-5 text-primary" />
          Automatic log
        </h2>
        <label className="flex cursor-pointer items-center justify-between gap-4">
          <span>
            <span className="font-medium">Sync Anki and log the reviews at {formatTime(autoLog.at)}</span>
            <span className="block text-sm text-base-content/70">
              While Anki is closed, the reviews wait. They get a log on their own day when Anki is open again.
            </span>
          </span>
          <input
            type="checkbox"
            className="toggle toggle-primary"
            checked={autoLog.isOn}
            disabled={update.isPending}
            onChange={(event) => update.mutate(event.target.checked)}
          />
        </label>
        {autoLog.isOn && status && <OpenAnki status={status} />}
      </div>
    </section>
  );
}

/** Opens a closed Anki for the log. The choice and the path are only for this computer. */
function OpenAnki({ status: { anki, canPick } }: { status: IProgramStatus }) {
  const queryClient = useQueryClient();
  const [typed, setTyped] = useState<string | null>(null);
  const refresh = () => queryClient.invalidateQueries({ queryKey: ['programs', 'status'] });
  const choose = useMutation({
    mutationFn: (opens: boolean) => setAnkiProgramFn({ opens }),
    onSettled: refresh,
    onError: (error) => toast.error(getApiErrorMessage(error)),
  });
  const save = useMutation({
    mutationFn: (path: string) => setAnkiProgramFn({ path }),
    onSuccess: async () => {
      await refresh();
      setTyped(null);
      toast.success('Saved');
    },
  });
  const path = typed ?? anki.path ?? '';
  const submit = (event: FormEvent) => {
    event.preventDefault();
    save.mutate(path);
  };

  return (
    <>
      <label className="flex cursor-pointer items-center justify-between gap-4">
        <span>
          <span className="font-medium">Open Anki for it on this computer</span>
          <span className="block text-sm text-base-content/70">Not while you play a linked game. Anki stays open.</span>
        </span>
        <input
          type="checkbox"
          className="toggle toggle-primary"
          checked={anki.opens}
          disabled={choose.isPending}
          onChange={(event) => choose.mutate(event.target.checked)}
        />
      </label>
      {anki.opens && (
        <form noValidate className="flex flex-col gap-2 sm:flex-row sm:items-end" onSubmit={submit}>
          <div className="flex-1">
            <Field label="Path of Anki" error={save.error ? getApiErrorMessage(save.error) : undefined}>
              {(id) => (
                <ProgramFileInput
                  id={id}
                  value={path}
                  placeholder="The app did not find Anki"
                  canPick={canPick}
                  onChange={(next) => {
                    setTyped(next);
                    save.reset();
                  }}
                />
              )}
            </Field>
          </div>
          <Button type="submit" loading={save.isPending}>
            Save path
          </Button>
        </form>
      )}
    </>
  );
}
