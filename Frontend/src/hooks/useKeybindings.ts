import { useEffect, useRef } from 'react';
import { keybindingsOf, useKeybindingsStore } from '../store/keybindings';
import { KEYBINDING_IDS, KEYBINDING_LABELS, shortcutOf, type KeybindingId } from '../utils/keybindings';
import type { PageKey } from '../utils/keys';

/** The shortcuts as they are now, for the list that ? opens. */
export function keybindingKeys(actions: Record<KeybindingId, () => void>): PageKey[] {
  const shortcuts = keybindingsOf(useKeybindingsStore.getState().changed);
  return KEYBINDING_IDS.map((id) => ({
    key: shortcuts[id].toLowerCase().replace('ctrl', 'mod'),
    name: KEYBINDING_LABELS[id],
    everywhere: true,
    run: actions[id],
  }));
}

/** Runs the shortcuts of the whole app. They also work in a text field. */
export function useKeybindings(actions: Record<KeybindingId, () => void>) {
  const latest = useRef(actions);
  useEffect(() => {
    latest.current = actions;
  });
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      // AltGr counts as Ctrl and Alt on Windows, but it types a character.
      if (event.getModifierState?.('AltGraph')) return;
      const shortcut = shortcutOf(event);
      if (!shortcut) return;
      const shortcuts = keybindingsOf(useKeybindingsStore.getState().changed);
      const id = KEYBINDING_IDS.find((item) => shortcuts[item] === shortcut);
      if (!id) return;
      event.preventDefault();
      if (!event.repeat) latest.current[id]();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
}
