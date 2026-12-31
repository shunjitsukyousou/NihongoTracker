import { useState, type KeyboardEvent } from 'react';
import { shortcutOf } from '../../utils/keybindings';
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
  const [isRecording, setRecording] = useState(false);

  const record = (event: KeyboardEvent) => {
    if (!isRecording || event.key === 'Tab') return;
    // Without this, the press also runs the shortcut that has these keys now.
    event.preventDefault();
    event.stopPropagation();
    const shortcut = event.key === 'Escape' ? null : shortcutOf(event.nativeEvent);
    if (shortcut) onChange(shortcut);
    if (shortcut || event.key === 'Escape') setRecording(false);
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        className={isRecording ? 'btn btn-primary btn-sm min-w-36' : 'btn btn-outline btn-sm min-w-36'}
        aria-label={isRecording ? `Press the new keys for the ${name}` : `Change the ${name}, now ${value ?? 'off'}`}
        onClick={() => {
          onStart();
          setRecording(true);
        }}
        onKeyDown={record}
        onBlur={() => setRecording(false)}
      >
        {isRecording ? 'Press keys...' : (value?.split('+').join(' + ') ?? 'Off')}
      </button>
      {value && (
        <Button size="sm" appearance="ghost" aria-label={`Turn off the ${name}`} onClick={() => onChange(null)}>
          Turn off
        </Button>
      )}
    </div>
  );
}
