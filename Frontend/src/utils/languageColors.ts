/**
 * The colors for a language. Each one has a contrast of at least 3:1 with a dark and with a light surface.
 * A language without a choice gets the first free one. Keep the names equal to `COLORS` in Server/src/languages.rs.
 */
export const LANGUAGE_COLORS = {
  indigo: '#6366f1',
  orange: '#ea580c',
  teal: '#0d9488',
  red: '#ef4444',
  gold: '#b7791f',
  blue: '#3b82f6',
  green: '#16a34a',
  purple: '#a855f7',
  sky: '#0891b2',
  pink: '#ec4899',
} as const;

export type LanguageColor = keyof typeof LANGUAGE_COLORS;

const NAMES = Object.keys(LANGUAGE_COLORS) as LanguageColor[];
/** For a language that the user does not learn anymore. */
const OTHER = '#64748b';

/** The name of the color of each learned language. */
export function languageColors(languages: string[], chosen: Partial<Record<string, LanguageColor>> = {}): Record<string, LanguageColor> {
  const taken = new Set(languages.map((code) => chosen[code]));
  const free = NAMES.filter((name) => !taken.has(name));
  let next = 0;
  return Object.fromEntries(
    languages.map((code) => {
      const color = chosen[code];
      return [code, color && NAMES.includes(color) ? color : (free[next++] ?? NAMES[next % NAMES.length])];
    }),
  );
}

/** The color of one language for a chart. */
export function languageColor(code: string, languages: string[], chosen: Partial<Record<string, LanguageColor>> = {}): string {
  const name = languageColors(languages, chosen)[code] ?? chosen[code];
  return LANGUAGE_COLORS[name as LanguageColor] ?? OTHER;
}
