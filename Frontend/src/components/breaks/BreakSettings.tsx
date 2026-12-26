import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'react-toastify';
import { setBreakMinutesFn } from '../../api/breaksApi';
import { useSlowDown } from '../../hooks/useSlowDown';
import { BREAKS_KEY, useBreaks } from '../../hooks/useBreaks';
import { getApiErrorMessage } from '../../utils/apiError';
import { readAmount } from '../../utils/sessionTarget';
import Button from '../ui/Button';

const DEFAULT_MINUTES = 50;
/** Keep it equal to `MAX_MINUTES` in `Server/src/breaks.rs`. */
const MAX_MINUTES = 240;
const EVERY = 60_000;

/** The time of the message that offers a break. */
export default function BreakSettings() {
  const queryClient = useQueryClient();
  const breaks = useBreaks({ every: EVERY });
  const slowsAfter = useSlowDown()?.slowsAfter;
  const [text, setText] = useState<string | null>(null);
  const save = useMutation({
    mutationFn: setBreakMinutesFn,
    onSuccess: (answer) => queryClient.setQueryData(BREAKS_KEY, answer),
    onError: (error) => toast.error(getApiErrorMessage(error)),
    onSettled: () => setText(null),
  });
  if (!breaks) return null;
  const { minutes } = breaks;
  const saveText = () => {
    if (text === null || text.trim() === String(minutes)) return setText(null);
    const next = readAmount('minutes', text);
    if (!next || next > MAX_MINUTES) {
      toast.error(`Enter 1 to ${MAX_MINUTES} minutes`);
      return setText(null);
    }
    save.mutate(next);
  };
  return (
    <div className="flex w-full flex-wrap items-center justify-between gap-4">
      <label htmlFor="break-toggle" className="cursor-pointer font-medium">
        Remind me to take a break
      </label>
      <div className="flex flex-wrap items-center gap-3">
        {minutes !== null && slowsAfter && slowsAfter !== minutes && (
          <span className="flex items-center gap-1 text-sm">
            You read slower after {slowsAfter} min
            <Button appearance="ghost" variant="primary" size="sm" disabled={save.isPending} onClick={() => save.mutate(slowsAfter)}>
              Use it
            </Button>
          </span>
        )}
        {minutes !== null && (
          <label className="flex items-center gap-2 text-sm">
            After
            <input
              inputMode="numeric"
              aria-label="Minutes until a break"
              className="input input-sm w-16 text-center focus:input-primary"
              value={text ?? String(minutes)}
              onChange={(event) => setText(event.target.value)}
              onBlur={saveText}
              onKeyDown={(event) => event.key === 'Enter' && event.currentTarget.blur()}
            />
            min
          </label>
        )}
        <input
          id="break-toggle"
          type="checkbox"
          className="toggle toggle-accent"
          checked={minutes !== null}
          disabled={save.isPending}
          onChange={(event) => save.mutate(event.target.checked ? DEFAULT_MINUTES : null)}
        />
      </div>
    </div>
  );
}
