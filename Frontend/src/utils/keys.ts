/** A key of a page. `mod+` is Ctrl, or Command on a Mac. Such a key also works in a field and over a dialog. */
export interface PageKey {
  /** The character of the key in lower case. Space is a space. */
  key: string;
  name: string;
  run: () => void;
  /** The key works on each page. */
  everywhere?: boolean;
}

/** A key for the list only, because the browser, the app, or a dialog reads it. */
export type ListedKey = Pick<PageKey, 'key' | 'name'>;

type Press = Pick<KeyboardEvent, 'key' | 'repeat' | 'ctrlKey' | 'metaKey' | 'altKey'> &
  Partial<Pick<KeyboardEvent, 'getModifierState'>>;

export function findKey<Key extends ListedKey>(keys: Key[], press: Press): Key | undefined {
  // An input method for Chinese or Japanese can give the wide form of the question mark.
  const pressed = press.key === '？' ? '?' : press.key.toLowerCase();
  // Windows reports AltGr as Ctrl and Alt. Some keyboards need it for the question mark.
  const isPlain = press.getModifierState?.('AltGraph') || !(press.ctrlKey || press.metaKey || press.altKey);
  if (isPlain) return press.repeat ? undefined : keys.find(({ key }) => key === pressed);
  if (press.altKey) return undefined;
  return keys.find(({ key }) => key === `mod+${pressed}`);
}

const NAMES: Record<string, string> = {
  ' ': 'Space',
  alt: 'Alt',
  ctrl: 'Ctrl',
  backspace: 'Backspace',
  enter: 'Enter',
  escape: 'Esc',
  shift: 'Shift',
  arrowdown: '↓',
  arrowleft: '←',
  arrowright: '→',
  arrowup: '↑',
};

/** The caps to draw for a key, such as `Ctrl` and `K`. */
export function keyCaps(key: string, isMac = /Mac|iPod|iPhone|iPad/.test(navigator.userAgent)): string[] {
  return key.split('+').map((part) => (part === 'mod' ? (isMac ? '⌘' : 'Ctrl') : (NAMES[part] ?? part.toUpperCase())));
}

/** `SearchModal` reads these keys itself. */
export const SEARCH_KEYS: ListedKey[] = [
  { key: 'arrowup+arrowdown', name: 'Select' },
  { key: 'enter', name: 'Open' },
  { key: 'shift+enter', name: 'Log' },
  { key: 'escape', name: 'Close' },
];
