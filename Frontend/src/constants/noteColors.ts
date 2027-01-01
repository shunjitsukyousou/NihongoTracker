/** The colors of a category: the square before its name, and its mentions in a text. `notebooks.rs` has the same ones. */
const COLORS: Record<string, { dot: string; mention: string }> = {
  primary: { dot: 'bg-primary', mention: 'bg-primary/25 decoration-primary hover:bg-primary/40' },
  info: { dot: 'bg-info', mention: 'bg-info/20 decoration-info hover:bg-info/35' },
  warning: { dot: 'bg-warning', mention: 'bg-warning/20 decoration-warning hover:bg-warning/35' },
  error: { dot: 'bg-error', mention: 'bg-error/20 decoration-error hover:bg-error/35' },
  accent: { dot: 'bg-accent', mention: 'bg-accent/20 decoration-accent hover:bg-accent/35' },
  secondary: { dot: 'bg-secondary', mention: 'bg-secondary/20 decoration-secondary hover:bg-secondary/35' },
  success: { dot: 'bg-success', mention: 'bg-success/20 decoration-success hover:bg-success/35' },
  neutral: { dot: 'bg-base-content/50', mention: 'bg-base-content/10 decoration-base-content/50 hover:bg-base-content/20' },
};

/** The names for a screen reader and for the choice of a color. */
export const NOTE_COLORS = [
  { value: 'primary', label: 'Indigo' },
  { value: 'info', label: 'Blue' },
  { value: 'accent', label: 'Teal' },
  { value: 'success', label: 'Green' },
  { value: 'warning', label: 'Yellow' },
  { value: 'error', label: 'Red' },
  { value: 'secondary', label: 'Pink' },
  { value: 'neutral', label: 'Gray' },
];

export const noteColor = (name: string | undefined) => COLORS[name ?? ''] ?? COLORS.neutral;

/** The first color that no category has. */
export const nextNoteColor = (used: string[]) => NOTE_COLORS.find(({ value }) => !used.includes(value))?.value ?? 'neutral';
