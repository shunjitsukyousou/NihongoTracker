import { keyCaps } from './keys';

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

/** These keep the name of `KeyboardEvent.code`. `NAMED` in `Server/src/hotkey.rs` has the same ones. */
const NAMED_KEYS = new Set(
  (
    'Backspace Tab Enter Pause Escape Space PageUp PageDown End Home ArrowLeft ArrowUp ArrowRight ArrowDown PrintScreen ' +
    'Insert Delete ContextMenu NumpadMultiply NumpadAdd NumpadSubtract NumpadDecimal NumpadDivide ScrollLock NumpadComma ' +
    'Minus Equal BracketLeft BracketRight Semicolon Quote Backquote Backslash Comma Period Slash IntlBackslash IntlRo IntlYen'
  ).split(' '),
);

/** Text fields need these keys. */
const EDITING_KEYS = ['A', 'C', 'V', 'X', 'Y', 'Z'].map((key) => `Ctrl+${key}`);

function keyName({ key, code }: KeyPress): string | null {
  if (/^[a-z]$/i.test(key)) return key.toUpperCase();
  if (/^F\d{1,2}$/.test(key)) return key;
  // Without Num Lock, or with Shift, the number keys at the side do the work of other keys.
  if (/^Numpad\d$/.test(code)) return /^\d$/.test(key) ? code : NAMED_KEYS.has(key) ? key : null;
  if (NAMED_KEYS.has(key)) return key;
  if (NAMED_KEYS.has(code)) return code;
  // Shift changes the character of a digit, and an input method hides the letter.
  return /^(?:Key|Digit)([A-Z0-9])$/.exec(code)?.[1] ?? null;
}

/** The text of a press, such as `Ctrl+Shift+A`. Null when the press has only held keys, such as Ctrl alone. */
export function shortcutOf(event: KeyPress, isMac = /Mac|iPod|iPhone|iPad/.test(navigator.userAgent)): string | null {
  const key = keyName(event);
  if (!key) return null;
  const ctrl = event.ctrlKey || (isMac && event.metaKey);
  const win = event.metaKey && !isMac;
  const parts = [ctrl && 'Ctrl', event.altKey && 'Alt', event.shiftKey && 'Shift', win && 'Win', key];
  return parts.filter(Boolean).join('+');
}

/** Windows tells a page about Print Screen only when the key goes up. */
export const isPress = ({ type, key }: Pick<KeyboardEvent, 'type' | 'key'>) =>
  type === (key === 'PrintScreen' ? 'keyup' : 'keydown');

/** If a text field needs these keys. The other ones also work in a field. */
export function isForText(shortcut: string): boolean {
  const held = shortcut.split('+');
  const key = held.pop()!;
  if (/^F\d/.test(key)) return false;
  const typesNothing = held.some((name) => name !== 'Shift') && /^[A-Z0-9]$/.test(key);
  return !typesNothing || EDITING_KEYS.includes(shortcut);
}

/** If the press is one key that types a character. It needs another key with it. */
const isCharacterAlone = (shortcut: string) =>
  /^([A-Z0-9]|Space|Numpad.+|Minus|Equal|Bracket.+|Semicolon|Quote|Back(quote|slash)|Comma|Period|Slash|Intl.+)$/.test(shortcut);

/** If these keys press the button or the link that has the focus. */
export const pressesButtons = (shortcut: string) => /^(Shift\+)?(Enter|Space)$/.test(shortcut);

/** The keys in the form of the list that ? opens. */
export const listedKey = (shortcut: string) => shortcut.toLowerCase().replace('ctrl', 'mod');

/** The keys to show, such as `Ctrl + Page Up`. */
export const shortcutText = (shortcut: string) => keyCaps(listedKey(shortcut)).join(' + ');

/** Why a shortcut cannot belong to an action, or null when it can. */
export function shortcutProblem(shortcut: string, id: KeybindingId, all: Keybindings): string | null {
  if (isCharacterAlone(shortcut)) return 'Use this key with Ctrl, Alt, or Shift';
  const other = KEYBINDING_IDS.find((item) => item !== id && all[item] === shortcut);
  return other ? `${shortcutText(shortcut)} is already the shortcut of "${KEYBINDING_LABELS[other]}".` : null;
}
