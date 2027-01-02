import { useEffect, useRef } from 'react';
import { keybindingsOf, useKeybindingsStore } from '../store/keybindings';
import {
  isForText,
  isPress,
  KEYBINDING_IDS,
  KEYBINDING_LABELS,
  listedKey,
  pressesButtons,
  shortcutOf,
  type KeybindingId,
} from '../utils/keybindings';
import { findKey, type PageKey } from '../utils/keys';
import { belongsToPart, currentKeys } from './useKeys';

/** The shortcuts as they are now, for the list that ? opens. */
export function keybindingKeys(actions: Record<KeybindingId, () => void>): PageKey[] {
  const shortcuts = keybindingsOf(useKeybindingsStore.getState().changed);
  return KEYBINDING_IDS.map((id) => ({
    key: listedKey(shortcuts[id]),
    name: KEYBINDING_LABELS[id],
    everywhere: true,
    run: actions[id],
  }));
}

/** Runs the shortcuts of the whole app. They also work in a text field, except the ones that a field needs. */
export function useKeybindings(actions: Record<KeybindingId, () => void>) {
  const latest = useRef(actions);
  useEffect(() => {
    latest.current = actions;
  });
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      // AltGr counts as Ctrl and Alt on Windows, but it types a character.
      if (!isPress(event)) return;
      if (event.getModifierState?.('AltGraph')) return;
      const shortcut = shortcutOf(event);
      if (!shortcut) return;
      const shortcuts = keybindingsOf(useKeybindingsStore.getState().changed);
      const id = KEYBINDING_IDS.find((item) => shortcuts[item] === shortcut);
      if (!id) return;
      const target = event.target as HTMLElement;
      if (isForText(shortcut) && belongsToPart(target)) return;
      if (pressesButtons(shortcut) && target.closest('button, a, summary, [role="button"]')) return;
      // The page has the same key.
      if (findKey(currentKeys(), event)) return;
      event.preventDefault();
      if (!event.repeat) latest.current[id]();
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('keyup', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('keyup', onKey);
    };
  }, []);
}
