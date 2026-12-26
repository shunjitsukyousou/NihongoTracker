import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { DEFAULT_KEYBINDINGS, type KeybindingId, type Keybindings } from '../utils/keybindings';

interface KeybindingsState {
  /** Only the shortcuts that the user changed. */
  changed: Partial<Keybindings>;
  setKeybinding: (id: KeybindingId, shortcut: string) => void;
}

/** The keyboard shortcuts belong to this device. */
export const useKeybindingsStore = create<KeybindingsState>()(
  persist(
    (set) => ({
      changed: {},
      setKeybinding: (id, shortcut) => set(({ changed }) => ({ changed: { ...changed, [id]: shortcut } })),
    }),
    { name: 'keybindings' },
  ),
);

export const keybindingsOf = (changed: Partial<Keybindings>): Keybindings => ({ ...DEFAULT_KEYBINDINGS, ...changed });
