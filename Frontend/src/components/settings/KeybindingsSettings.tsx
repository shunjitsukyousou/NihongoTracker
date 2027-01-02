import { useState } from 'react';
import { Keyboard } from 'lucide-react';
import { useKeyRecording } from '../../hooks/useKeyRecording';
import { keybindingsOf, useKeybindingsStore } from '../../store/keybindings';
import {
  DEFAULT_KEYBINDINGS,
  KEYBINDING_IDS,
  KEYBINDING_LABELS,
  shortcutProblem,
  shortcutText,
  type KeybindingId,
} from '../../utils/keybindings';
import ScreenshotKeyRow from './ScreenshotKeyRow';

/** Settings › Keybindings. */
export default function KeybindingsSettings() {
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
          {KEYBINDING_IDS.map((id) => (
            <KeybindingRow key={id} id={id} />
          ))}
          <ScreenshotKeyRow />
        </ul>
        <p className="text-sm text-base-content/70">
          Use any key with Ctrl, Alt, Shift, or Win. A key that types nothing, such as F9, also works alone. In a text field, keys
          that type or edit text do only that. Escape cancels.
        </p>
      </div>
    </div>
  );
}

function KeybindingRow({ id }: { id: KeybindingId }) {
  const { changed, setKeybinding } = useKeybindingsStore();
  const shortcuts = keybindingsOf(changed);
  const [problem, setProblem] = useState<string | null>(null);
  const label = KEYBINDING_LABELS[id];

  const save = (shortcut: string) => {
    const text = shortcutProblem(shortcut, id, shortcuts);
    setProblem(text);
    if (!text) setKeybinding(id, shortcut);
    return !text;
  };
  const { isRecording, buttonProps } = useKeyRecording({ onStart: () => setProblem(null), onRecord: save });

  return (
    <li className="py-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-medium">{label}</span>
        <div className="flex items-center gap-2">
          {shortcuts[id] !== DEFAULT_KEYBINDINGS[id] && (
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              aria-label={`Reset the shortcut of ${label}`}
              onClick={() => save(DEFAULT_KEYBINDINGS[id])}
            >
              Reset
            </button>
          )}
          <button
            type="button"
            className={isRecording ? 'btn btn-primary btn-sm min-w-36' : 'btn btn-outline btn-sm min-w-36'}
            aria-label={isRecording ? `Press the new keys for ${label}` : `Change the shortcut of ${label}, now ${shortcuts[id]}`}
            {...buttonProps}
          >
            {isRecording ? 'Press keys...' : shortcutText(shortcuts[id])}
          </button>
        </div>
      </div>
      {problem && (
        <p role="alert" className="mt-1 text-sm text-error">
          {problem}
        </p>
      )}
    </li>
  );
}
