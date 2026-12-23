import { BTN } from '../../components/ui/buttons';
import { CAUSE_LABELS } from '../labels';
import { WRONG_CAUSES, type WrongCause } from '../types';

/** Why a try went wrong. A press on the selected one removes it. */
export default function CausePicker({
  label,
  value,
  disabled,
  onChange,
}: {
  label: string;
  value: WrongCause | null;
  disabled?: boolean;
  onChange: (cause: WrongCause | null) => void;
}) {
  return (
    <div role="group" aria-label={label} className="join">
      {WRONG_CAUSES.map((cause) => (
        <button
          key={cause}
          type="button"
          aria-pressed={value === cause}
          disabled={disabled}
          className={value === cause ? BTN.segmentActive : BTN.segment}
          onClick={() => onChange(value === cause ? null : cause)}
        >
          {CAUSE_LABELS[cause]}
        </button>
      ))}
    </div>
  );
}
