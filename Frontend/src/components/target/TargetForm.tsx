import { useState, type FormEvent } from 'react';
import {
  readAmount, saveTarget, TARGET_LABELS, TARGET_LIMITS, type SessionTarget, type TargetKind, type TargetSource,
} from '../../utils/sessionTarget';
import { useSlowDown } from '../../hooks/useSlowDown';
import { numberText } from '../../utils/numberText';
import Button from '../ui/Button';
import { BTN } from '../ui/buttons';

const KINDS: TargetKind[] = ['minutes', 'chars', 'exercises'];

interface TargetFormProps {
  source: TargetSource;
  target: SessionTarget | null;
  onClose: () => void;
}

/** Sets, changes, or removes the target of a session. It also fits in the small window. */
export default function TargetForm({ source, target, onClose }: TargetFormProps) {
  const kinds = KINDS.filter((kind) => kind in source.amounts);
  const [kind, setKind] = useState(target?.kind ?? kinds[0]);
  const [text, setText] = useState(target ? String(target.amount) : '');
  const [wrong, setWrong] = useState(false);
  const slowsAfter = useSlowDown({ enabled: 'chars' in source.amounts })?.slowsAfter;

  const save = (event: FormEvent) => {
    event.preventDefault();
    const amount = readAmount(kind, text);
    setWrong(!amount);
    if (!amount) return;
    saveTarget({ kind, amount, session: source.session });
    onClose();
  };

  return (
    <form className="flex w-full flex-col gap-2" aria-label="Session target" onSubmit={save}>
      {kinds.length > 1 && (
        <div className="join w-full" role="group" aria-label="Kind of target">
          {kinds.map((other) => (
            <button
              key={other}
              type="button"
              className={`flex-1 px-1 ${other === kind ? BTN.segmentActive : BTN.segment}`}
              aria-pressed={other === kind}
              onClick={() => setKind(other)}
            >
              {TARGET_LABELS[other]}
            </button>
          ))}
        </div>
      )}
      <input
        inputMode="numeric"
        autoFocus
        aria-label={TARGET_LABELS[kind]}
        aria-invalid={wrong}
        placeholder={TARGET_LABELS[kind]}
        className="input input-sm w-full focus:input-primary"
        value={text}
        onChange={(event) => setText(event.target.value)}
      />
      {kind === 'minutes' && slowsAfter && text !== String(slowsAfter) && (
        <button type="button" className="link text-left text-xs" onClick={() => setText(String(slowsAfter))}>
          You read slower after {slowsAfter} min
        </button>
      )}
      {wrong && (
        <p role="alert" className="text-xs text-error">
          Enter a number from 1 to {numberText(TARGET_LIMITS[kind])}.
        </p>
      )}
      <div className="flex gap-2">
        {target && (
          <Button
            appearance="ghost"
            variant="error"
            size="sm"
            onClick={() => {
              saveTarget(null);
              onClose();
            }}
          >
            Remove
          </Button>
        )}
        <Button appearance="ghost" size="sm" className="ml-auto" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit" variant="primary" size="sm">
          Set target
        </Button>
      </div>
    </form>
  );
}
