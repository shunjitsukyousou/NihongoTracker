import { describe, expect, it } from 'vitest';
import { DEFAULT_KEYBINDINGS, shortcutOf, shortcutProblem } from './keybindings';

const press = (key: string, code: string, held: string[] = []) =>
  shortcutOf({
    key,
    code,
    ctrlKey: held.includes('ctrl'),
    metaKey: held.includes('meta'),
    altKey: held.includes('alt'),
    shiftKey: held.includes('shift'),
  });

describe('shortcutOf', () => {
  it('names a press', () => {
    expect(press('A', 'KeyA', ['ctrl', 'shift'])).toBe('Ctrl+Shift+A');
    expect(press('k', 'KeyK', ['meta'])).toBe('Ctrl+K');
    expect(press('!', 'Digit1', ['alt', 'shift'])).toBe('Alt+Shift+1');
    expect(press('F2', 'F2')).toBe('F2');
  });

  it('follows the letter of the layout, and the place of the key with an input method', () => {
    expect(press('a', 'KeyQ', ['ctrl'])).toBe('Ctrl+A');
    expect(press('Process', 'KeyS', ['ctrl', 'shift'])).toBe('Ctrl+Shift+S');
  });

  it('refuses typed characters and held keys alone', () => {
    expect(press('A', 'KeyA', ['shift'])).toBeNull();
    expect(press('Shift', 'ShiftLeft', ['ctrl', 'shift'])).toBeNull();
    expect(press('Enter', 'Enter', ['ctrl'])).toBeNull();
  });
});

describe('shortcutProblem', () => {
  it('refuses the shortcut of another action and the editing keys', () => {
    expect(shortcutProblem('Ctrl+K', 'stemLog', DEFAULT_KEYBINDINGS)).toContain('"Search"');
    expect(shortcutProblem('Ctrl+C', 'stemLog', DEFAULT_KEYBINDINGS)).toContain('edits text');
    expect(shortcutProblem('Ctrl+Shift+S', 'stemLog', DEFAULT_KEYBINDINGS)).toBeNull();
  });
});
