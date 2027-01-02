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
  space: 'Space',
  alt: 'Alt',
  ctrl: 'Ctrl',
  backspace: 'Backspace',
  enter: 'Enter',
  escape: 'Esc',
  shift: 'Shift',
  win: 'Win',
  tab: 'Tab',
  insert: 'Insert',
  delete: 'Delete',
  home: 'Home',
  end: 'End',
  pageup: 'Page Up',
  pagedown: 'Page Down',
  printscreen: 'Print Screen',
  scrolllock: 'Scroll Lock',
  pause: 'Pause',
  contextmenu: 'Menu',
  numpadadd: 'Num +',
  numpadsubtract: 'Num -',
  numpadmultiply: 'Num *',
  numpaddivide: 'Num /',
  numpaddecimal: 'Num .',
  numpadcomma: 'Num ,',
  minus: '-',
  equal: '=',
  bracketleft: '[',
  bracketright: ']',
  semicolon: ';',
  quote: "'",
  backquote: '`',
  backslash: '\\',
  comma: ',',
  period: '.',
  slash: '/',
  intlbackslash: '\\',
  intlro: '/',
  intlyen: '¥',
  arrowdown: '↓',
  arrowleft: '←',
  arrowright: '→',
  arrowup: '↑',
};

/** The characters of the keyboard of the user, by the place of the key. Chromium has them only in a secure context. */
const layout = new Map<string, string>();
const keyboard = (navigator as { keyboard?: { getLayoutMap?: () => Promise<Map<string, string>> } }).keyboard;
keyboard
  ?.getLayoutMap?.()
  .then((map) => map.forEach((character, code) => layout.set(code.toLowerCase(), character)))
  .catch(() => undefined);

function capOf(part: string): string {
  const digit = /^numpad(\d)$/.exec(part)?.[1];
  if (digit) return `Num ${digit}`;
  return layout.get(part)?.toUpperCase() ?? NAMES[part] ?? part.toUpperCase();
}

/** The caps to draw for a key, such as `Ctrl` and `K`. */
export function keyCaps(key: string, isMac = /Mac|iPod|iPhone|iPad/.test(navigator.userAgent)): string[] {
  return key.split('+').map((part) => (part === 'mod' ? (isMac ? '⌘' : 'Ctrl') : capOf(part)));
}

/** `SearchModal` reads these keys itself. */
export const SEARCH_KEYS: ListedKey[] = [
  { key: 'arrowup+arrowdown', name: 'Select' },
  { key: 'enter', name: 'Open' },
  { key: 'shift+enter', name: 'Log' },
  { key: 'escape', name: 'Close' },
];
