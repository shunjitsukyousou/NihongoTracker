import { useState, type KeyboardEvent } from 'react';
import { isPress, shortcutOf } from '../utils/keybindings';

/** Records a shortcut on a button. Give false from `onRecord` to wait for another one. */
export function useKeyRecording({ onStart, onRecord }: { onStart: () => void; onRecord: (shortcut: string) => boolean | void }) {
  const [isRecording, setRecording] = useState(false);

  const record = (event: KeyboardEvent) => {
    const hasOther = event.ctrlKey || event.altKey || event.metaKey;
    if (!isRecording || (event.key === 'Tab' && !hasOther)) return;
    // Without this, the press also runs the shortcut that has these keys now.
    event.preventDefault();
    event.stopPropagation();
    // Enter starts the recording, and it can still be down.
    if (event.repeat || !isPress(event.nativeEvent)) return;
    if (event.key === 'Escape' && !hasOther && !event.shiftKey) {
      onStart();
      setRecording(false);
      return;
    }
    const shortcut = shortcutOf(event.nativeEvent);
    if (shortcut && onRecord(shortcut) !== false) setRecording(false);
  };

  return {
    isRecording,
    buttonProps: {
      onClick: () => {
        onStart();
        setRecording(true);
      },
      onKeyDown: record,
      onKeyUp: record,
      onBlur: () => setRecording(false),
    },
  };
}
