import { useKeyRecording } from '../../hooks/useKeyRecording';
import { shortcutText } from '../../utils/keybindings';
import Button from '../ui/Button';

interface KeyRecorderProps {
  /** Such as "screenshot key". */
  name: string;
  /** Such as `Ctrl+F10`. Null when it is off. */
  value: string | null;
  onChange: (key: string | null) => void;
  /** A new try starts, so an old error can go away. */
  onStart: () => void;
}

/** Shows a key that works in games, records another one, and turns it off. */
export default function KeyRecorder({ name, value, onChange, onStart }: KeyRecorderProps) {
  const { isRecording, buttonProps } = useKeyRecording({ onStart, onRecord: onChange });
  return (
    <div className="flex flex-wrap items-center gap-2">
      {value && (
        <Button size="sm" appearance="ghost" aria-label={`Turn off the ${name}`} onClick={() => onChange(null)}>
          Turn off
        </Button>
      )}
      <button
        type="button"
        className={isRecording ? 'btn btn-primary btn-sm min-w-36' : 'btn btn-outline btn-sm min-w-36'}
        aria-label={isRecording ? `Press the new keys for the ${name}` : `Change the ${name}, now ${value ?? 'off'}`}
        {...buttonProps}
      >
        {isRecording ? 'Press keys...' : value ? shortcutText(value) : 'Off'}
      </button>
    </div>
  );
}
