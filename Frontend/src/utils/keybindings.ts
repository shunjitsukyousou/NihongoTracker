export const DEFAULT_KEYBINDINGS = {
  search: 'Ctrl+K',
  languageLog: 'Ctrl+Shift+A',
  stemLog: 'Ctrl+Shift+S',
};

export type KeybindingId = keyof typeof DEFAULT_KEYBINDINGS;
export type Keybindings = Record<KeybindingId, string>;

export const KEYBINDING_LABELS: Record<KeybindingId, string> = {
  search: 'Search',
  languageLog: 'New language log',
  stemLog: 'New STEM log',
};

export const KEYBINDING_IDS = Object.keys(DEFAULT_KEYBINDINGS) as KeybindingId[];

type KeyPress = Pick<KeyboardEvent, 'key' | 'code' | 'ctrlKey' | 'metaKey' | 'altKey' | 'shiftKey'>;

/** Text fields need these keys. */
const EDITING_KEYS = ['A', 'C', 'V', 'X', 'Y', 'Z'].map((key) => `Ctrl+${key}`);

function keyName({ key, code }: KeyPress): string | null {
  if (/^[a-z]$/i.test(key)) return key.toUpperCase();
  if (/^F\d{1,2}$/.test(key)) return key;
  // Shift changes the character of a digit, and an input method hides the letter.
  return /^(?:Key|Digit)([A-Z0-9])$/.exec(code)?.[1] ?? null;
}

/** The text of a press, such as `Ctrl+Shift+A`. Null when the press cannot be a shortcut. */
export function shortcutOf(event: KeyPress): string | null {
  const key = keyName(event);
  const ctrl = event.ctrlKey || event.metaKey;
  if (!key || !(ctrl || event.altKey || /^F\d/.test(key))) return null;
  const parts = [ctrl && 'Ctrl', event.altKey && 'Alt', event.shiftKey && 'Shift', key];
  return parts.filter(Boolean).join('+');
}

/** Why a shortcut cannot belong to an action, or null when it can. */
export function shortcutProblem(shortcut: string, id: KeybindingId, all: Keybindings): string | null {
  if (EDITING_KEYS.includes(shortcut)) return `${shortcut} edits text, so it cannot be a shortcut.`;
  const other = KEYBINDING_IDS.find((item) => item !== id && all[item] === shortcut);
  return other ? `${shortcut} is already the shortcut of "${KEYBINDING_LABELS[other]}".` : null;
}
