import { describe, expect, it } from 'vitest';
import { DEFAULT_KEYBINDINGS, isForText, shortcutOf, shortcutProblem, shortcutText } from './keybindings';

const press = (key: string, code: string, held: string[] = [], isMac = false) =>
  shortcutOf({
    key,
    code,
    ctrlKey: held.includes('ctrl'),
    metaKey: held.includes('meta'),
    altKey: held.includes('alt'),
    shiftKey: held.includes('shift'),
  }, isMac);

describe('shortcutOf', () => {
  it('names a press', () => {
    expect(press('A', 'KeyA', ['ctrl', 'shift'])).toBe('Ctrl+Shift+A');
    expect(press('k', 'KeyK', ['meta'], true)).toBe('Ctrl+K');
    expect(press('k', 'KeyK', ['shift', 'meta'])).toBe('Shift+Win+K');
    expect(press('!', 'Digit1', ['alt', 'shift'])).toBe('Alt+Shift+1');
    expect(press('F2', 'F2')).toBe('F2');
  });

  it('follows the letter of the layout, and the place of the key with an input method', () => {
    expect(press('a', 'KeyQ', ['ctrl'])).toBe('Ctrl+A');
    expect(press('Process', 'KeyS', ['ctrl', 'shift'])).toBe('Ctrl+Shift+S');
  });

  it('takes each key, alone or with others', () => {
    expect(press('a', 'KeyA')).toBe('A');
    expect(press('A', 'KeyA', ['shift'])).toBe('Shift+A');
    expect(press('Enter', 'Enter', ['ctrl'])).toBe('Ctrl+Enter');
    expect(press('PrintScreen', 'PrintScreen')).toBe('PrintScreen');
    expect(press('ç', 'Semicolon', ['alt'])).toBe('Alt+Semicolon');
    expect(press('Dead', 'BracketLeft')).toBe('BracketLeft');
    expect(press(' ', 'Space', ['shift'])).toBe('Shift+Space');
  });

  it('reads the keys at the side by what they do', () => {
    expect(press('7', 'Numpad7')).toBe('Numpad7');
    expect(press('Home', 'Numpad7')).toBe('Home');
    expect(press('Delete', 'NumpadDecimal')).toBe('Delete');
    expect(press('+', 'NumpadAdd')).toBe('NumpadAdd');
  });

  it('refuses held keys alone', () => {
    expect(press('Shift', 'ShiftLeft', ['ctrl', 'shift'])).toBeNull();
    expect(press('Meta', 'MetaLeft', ['meta'])).toBeNull();
  });
});

describe('shortcutProblem', () => {
  it('refuses a character alone', () => {
    for (const shortcut of ['S', '7', 'Space', 'Numpad7', 'Semicolon']) {
      expect(shortcutProblem(shortcut, 'stemLog', DEFAULT_KEYBINDINGS), shortcut).toContain('with Ctrl');
      expect(shortcutProblem(`Shift+${shortcut}`, 'stemLog', DEFAULT_KEYBINDINGS), shortcut).toBeNull();
    }
    for (const shortcut of ['F9', 'PrintScreen', 'Home']) expect(shortcutProblem(shortcut, 'stemLog', DEFAULT_KEYBINDINGS), shortcut).toBeNull();
  });

  it('refuses the shortcut of another action', () => {
    expect(shortcutProblem('Ctrl+K', 'stemLog', DEFAULT_KEYBINDINGS)).toContain('"Search"');
    expect(shortcutProblem('Ctrl+C', 'stemLog', DEFAULT_KEYBINDINGS)).toBeNull();
    expect(shortcutProblem('Ctrl+Shift+S', 'stemLog', DEFAULT_KEYBINDINGS)).toBeNull();
  });
});

describe('isForText', () => {
  it('leaves a field the keys that type or edit', () => {
    for (const shortcut of ['S', 'Shift+S', 'Space', 'Ctrl+C', 'Ctrl+ArrowLeft', 'Alt+Semicolon']) expect(isForText(shortcut), shortcut).toBe(true);
    for (const shortcut of ['Ctrl+K', 'Alt+Shift+1', 'Shift+Win+S', 'F2', 'Shift+F2']) expect(isForText(shortcut), shortcut).toBe(false);
  });
});

describe('shortcutText', () => {
  it('names the keys', () => {
    expect(shortcutText('Ctrl+Shift+PageUp')).toBe('Ctrl + Shift + Page Up');
    expect(shortcutText('Numpad7')).toBe('Num 7');
  });
});
