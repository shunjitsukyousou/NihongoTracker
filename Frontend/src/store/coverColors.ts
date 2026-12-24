import { create } from 'zustand';
import { persist } from 'zustand/middleware';

interface CoverColors {
  isOn: boolean;
  /** The hue of the cover of the current title. Null keeps the colors of the theme. */
  hue: number | null;
  setOn: (isOn: boolean) => void;
  setHue: (hue: number | null) => void;
}

/** The choice and the last hue on this device. The app then starts in the right colors. */
export const useCoverColorsStore = create<CoverColors>()(
  persist(
    (set) => ({
      isOn: true,
      hue: null,
      setOn: (isOn) => set({ isOn }),
      setHue: (hue) => set({ hue }),
    }),
    { name: 'coverColors' }
  )
);

/** `index.css` makes the colors from these variables. Charts read colors that need plain numbers. */
export function showCoverColors({ isOn, hue }: Pick<CoverColors, 'isOn' | 'hue'>, root: HTMLElement) {
  const shown = isOn ? hue : null;
  root.toggleAttribute('data-cover-colors', shown !== null);
  for (const [name, turn] of [['', 0], ['-secondary', 60], ['-accent', 300]] as const) {
    if (shown === null) root.style.removeProperty(`--cover-hue${name}`);
    else root.style.setProperty(`--cover-hue${name}`, String((shown + turn) % 360));
  }
}
