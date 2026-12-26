import { describe, expect, it } from 'vitest';
import { findKey, keyCaps } from './keys';

const keys = ['r', ' ', '?', 'mod+k'].map((key) => ({ key, name: key }));
const press = (key: string, more = {}) =>
  findKey(keys, { key, repeat: false, ctrlKey: false, metaKey: false, altKey: false, ...more })?.key;

describe('findKey', () => {
  it('finds a plain key, also with Caps Lock', () => {
    expect(press('r')).toBe('r');
    expect(press('R')).toBe('r');
    expect(press(' ')).toBe(' ');
    expect(press('x')).toBeUndefined();
  });

  it('leaves the keys of the browser alone', () => {
    expect(press('r', { ctrlKey: true })).toBeUndefined();
    expect(press('r', { altKey: true })).toBeUndefined();
    expect(press('k')).toBeUndefined();
    expect(press('k', { ctrlKey: true, altKey: true })).toBeUndefined();
  });

  it('finds a key with Ctrl or Command', () => {
    expect(press('k', { ctrlKey: true })).toBe('mod+k');
    expect(press('K', { metaKey: true })).toBe('mod+k');
  });

  it('counts a held key once', () => {
    expect(press('r', { repeat: true })).toBeUndefined();
  });

  it('finds the question mark of other keyboards', () => {
    expect(press('？')).toBe('?');
    const altGr = { ctrlKey: true, altKey: true, getModifierState: (name: string) => name === 'AltGraph' };
    expect(press('?', altGr)).toBe('?');
  });
});

describe('keyCaps', () => {
  it('names the caps', () => {
    expect(keyCaps('mod+k', false)).toEqual(['Ctrl', 'K']);
    expect(keyCaps('mod+k', true)).toEqual(['⌘', 'K']);
    expect(keyCaps(' ', false)).toEqual(['Space']);
    expect(keyCaps('?', false)).toEqual(['?']);
    expect(keyCaps('alt+arrowleft', false)).toEqual(['Alt', '←']);
  });
});
