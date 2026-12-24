const KEY = 'dashboard:recentMediaLimit';
const DEFAULT = 6;

/** The most cards that Continue can show. */
export const MAX_CARDS = 12;

/** The number of cards belongs to this device. */
export function readCardLimit(): number {
  try {
    const saved = Number(localStorage.getItem(KEY));
    return Number.isInteger(saved) && saved >= 1 && saved <= MAX_CARDS ? saved : DEFAULT;
  } catch {
    return DEFAULT;
  }
}

export function saveCardLimit(limit: number) {
  try {
    localStorage.setItem(KEY, String(limit));
  } catch {
    // Without storage, the number stays for this visit.
  }
}
