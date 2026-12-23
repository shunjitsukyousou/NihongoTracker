import { useState } from 'react';
import { updateStemAttemptFn } from '../../api/stemApi';
import Button from '../../components/ui/Button';
import { BTN } from '../../components/ui/buttons';
import Field from '../../components/ui/Field';
import Modal from '../../components/ui/Modal';
import { getApiErrorMessage } from '../../utils/apiError';
import { readSeconds } from '../logForm';
import { useStemChange } from '../queries';
import type { AttemptResult, StemAttempt } from '../types';
import CausePicker from './CausePicker';

const RESULTS: AttemptResult[] = ['right', 'wrong'];

/** Changes the result, the cause, and the time of one try. */
export default function TryEditModal({
  attempt,
  onClose,
}: {
  attempt: StemAttempt;
  onClose: () => void;
}) {
  const start = (part: number) => (attempt.seconds && part ? String(part) : '');
  const [result, setResult] = useState(attempt.result);
  const [cause, setCause] = useState(attempt.cause);
  const [timeMinutes, setMinutes] = useState(start(Math.floor((attempt.seconds ?? 0) / 60)));
  const [timeSeconds, setSeconds] = useState(start((attempt.seconds ?? 0) % 60));
  const [error, setError] = useState<string>();
  const save = useStemChange(
    (seconds: number | null) => updateStemAttemptFn(attempt._id, { result, seconds, cause: result === 'wrong' ? cause : null }),
    {
      showsError: true,
      onSuccess: onClose,
    },
  );
  const submit = () => {
    const seconds = readSeconds({ timeMinutes, timeSeconds });
    setError(seconds === undefined ? 'Enter a time of at most one day.' : undefined);
    if (seconds !== undefined) save.mutate(seconds);
  };
  return (
    <Modal
      open
      onClose={onClose}
      size="sm"
      title="Edit try"
      actions={
        <>
          <Button appearance="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" loading={save.isPending} onClick={submit}>
            Save
          </Button>
        </>
      }
    >
      <Field label="Result">
        <div role="group" aria-label="Result" className="join">
          {RESULTS.map((value) => (
            <button
              key={value}
              type="button"
              aria-pressed={result === value}
              className={result === value ? BTN.segmentActive : BTN.segment}
              onClick={() => setResult(value)}
            >
              {value === 'right' ? 'Right' : 'Wrong'}
            </button>
          ))}
        </div>
      </Field>
      {result === 'wrong' && (
        <Field label="Why it went wrong">
          <CausePicker label="Why it went wrong" value={cause} onChange={setCause} />
        </Field>
      )}
      <Field
        label="Time"
        error={error ?? (save.error ? getApiErrorMessage(save.error) : undefined)}
      >
        <div className="flex items-center gap-2 text-sm">
          <input
            inputMode="numeric"
            aria-label="Minutes"
            className="input w-20 focus:input-primary"
            value={timeMinutes}
            onChange={(event) => setMinutes(event.target.value)}
          />
          min
          <input
            inputMode="numeric"
            aria-label="Seconds"
            className="input w-20 focus:input-primary"
            value={timeSeconds}
            onChange={(event) => setSeconds(event.target.value)}
          />
          s
        </div>
      </Field>
    </Modal>
  );
}
