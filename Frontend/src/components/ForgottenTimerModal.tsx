import { useState, type FormEvent } from 'react';
import { minutesText } from '../stem/labels';
import { DEFAULT_SESSION_MINUTES } from '../utils/forgottenTimer';
import Button from './ui/Button';
import Field from './ui/Field';
import Modal from './ui/Modal';

interface ForgottenTimerModalProps {
  /** The time that the timer counted. */
  minutes: number;
  /** The usual length of a session. Null when the logs do not show one. */
  usual: number | null;
  onSelect: (minutes: number) => void;
  onClose: () => void;
}

/** Asks for the real time of a session that ran for much longer than usual. */
export default function ForgottenTimerModal({ minutes: counted, usual, onSelect, onClose }: ForgottenTimerModalProps) {
  const suggestion = usual ?? DEFAULT_SESSION_MINUTES;
  const [hours, setHours] = useState(String(Math.floor(suggestion / 60)));
  const [minutes, setMinutes] = useState(String(suggestion % 60));
  const [hasError, setHasError] = useState(false);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const total = Math.floor(Number(hours) || 0) * 60 + Math.floor(Number(minutes) || 0);
    if (total >= 1 && total <= counted) onSelect(total);
    else setHasError(true);
  };

  const fields = [
    { label: 'Hours', unit: 'h', value: hours, setValue: setHours },
    { label: 'Minutes', unit: 'min', value: minutes, setValue: setMinutes },
  ];
  return (
    <Modal open onClose={onClose} title="Did you forget the timer?" size="sm">
      <form onSubmit={submit} noValidate className="space-y-3">
        <p>It ran for {minutesText(counted)}.</p>
        <Field
          label="Real time"
          aside={usual ? `Usually ${minutesText(usual)}` : undefined}
          error={hasError ? `Enter a time from 1 min to ${minutesText(counted)}` : undefined}
        >
          <div className="grid grid-cols-2 gap-2">
            {fields.map(({ label, unit, value, setValue }) => (
              <label key={label} className="input w-full">
                <input
                  type="number"
                  min={0}
                  aria-label={label}
                  value={value}
                  onChange={(event) => {
                    setValue(event.target.value);
                    setHasError(false);
                  }}
                />
                <span className="text-sm text-base-content/70" aria-hidden="true">{unit}</span>
              </label>
            ))}
          </div>
        </Field>
        <div className="modal-action">
          <Button appearance="ghost" onClick={() => onSelect(counted)}>
            Keep all
          </Button>
          <Button type="submit" variant="primary">
            Use this time
          </Button>
        </div>
      </form>
    </Modal>
  );
}
