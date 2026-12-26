import { useState, type KeyboardEvent } from 'react';
import { Keyboard } from 'lucide-react';
import { keybindingsOf, useKeybindingsStore } from '../../store/keybindings';
import {
  DEFAULT_KEYBINDINGS,
  KEYBINDING_IDS,
  KEYBINDING_LABELS,
  shortcutOf,
  shortcutProblem,
  type KeybindingId,
} from '../../utils/keybindings';

/** Settings › Keybindings. */
export default function KeybindingsSettings() {
  const { changed, setKeybinding } = useKeybindingsStore();
  const shortcuts = keybindingsOf(changed);
  const [recording, setRecording] = useState<KeybindingId | null>(null);
  const [problem, setProblem] = useState<{ id: KeybindingId; text: string } | null>(null);

  const save = (id: KeybindingId, shortcut: string) => {
    const text = shortcutProblem(shortcut, id, shortcuts);
    setProblem(text ? { id, text } : null);
    if (text) return;
    setKeybinding(id, shortcut);
    setRecording(null);
  };

  const record = (id: KeybindingId, event: KeyboardEvent) => {
    if (recording !== id || event.key === 'Tab') return;
    // Without this, the press also runs the shortcut that has these keys now.
    event.preventDefault();
    event.stopPropagation();
    if (event.key === 'Escape') {
      setRecording(null);
      setProblem(null);
      return;
    }
    const shortcut = shortcutOf(event.nativeEvent);
    if (shortcut) save(id, shortcut);
  };

  return (
    <div className="card surface">
      <div className="card-body">
        <div className="mb-4 flex items-center gap-3">
          <div className="rounded-lg bg-accent/10 p-3">
            <Keyboard className="h-6 w-6 text-accent" />
          </div>
          <h2 className="text-2xl font-bold">Keybindings</h2>
        </div>
        <ul className="divide-y divide-base-300">
          {KEYBINDING_IDS.map((id) => {
            const label = KEYBINDING_LABELS[id];
            const isRecording = recording === id;
            return (
              <li key={id} className="py-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-medium">{label}</span>
                  <div className="flex items-center gap-2">
                    {shortcuts[id] !== DEFAULT_KEYBINDINGS[id] && (
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        aria-label={`Reset the shortcut of ${label}`}
                        onClick={() => save(id, DEFAULT_KEYBINDINGS[id])}
                      >
                        Reset
                      </button>
                    )}
                    <button
                      type="button"
                      className={isRecording ? 'btn btn-primary btn-sm min-w-36' : 'btn btn-outline btn-sm min-w-36'}
                      aria-label={isRecording ? `Press the new keys for ${label}` : `Change the shortcut of ${label}, now ${shortcuts[id]}`}
                      onClick={() => {
                        setProblem(null);
                        setRecording(id);
                      }}
                      onKeyDown={(event) => record(id, event)}
                      onBlur={() => setRecording((now) => (now === id ? null : now))}
                    >
                      {isRecording ? 'Press keys...' : shortcuts[id].split('+').join(' + ')}
                    </button>
                  </div>
                </div>
                {problem?.id === id && (
                  <p role="alert" className="mt-1 text-sm text-error">
                    {problem.text}
                  </p>
                )}
              </li>
            );
          })}
        </ul>
        <p className="text-sm text-base-content/70">
          Use Ctrl or Alt with a letter or a digit, or a function key. Escape cancels.
        </p>
      </div>
    </div>
  );
}
