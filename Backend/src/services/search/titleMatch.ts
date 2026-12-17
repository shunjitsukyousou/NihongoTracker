/** Scores below this value never come from a title match. */
export const NO_TITLE_MATCH = 0;

const MIN_LENGTH_ONE_TYPO = 4;
// Two swapped letters count as two edits.
const MIN_LENGTH_TWO_TYPOS = 7;

/**
 * Makes titles comparable: full-width and half-width forms, letter case,
 * Latin accents, and katakana or hiragana do not matter.
 */
export function normalizeTitle(value: string): string {
  return value
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\u00c0-\u024f]/g, (letter) =>
      letter.normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    )
    .replace(/[\u30a1-\u30f6]/g, (letter) =>
      String.fromCharCode(letter.charCodeAt(0) - 0x60)
    )
    .replace(/[^\p{L}\p{N}\p{M}ー]+/gu, ' ')
    .trim();
}

/** Returns true when at most `max` edits turn `a` into `b`. */
export function withinEdits(a: string, b: string, max: number): boolean {
  if (Math.abs(a.length - b.length) > max) return false;
  let previous = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 1; i <= a.length; i += 1) {
    const current = [i];
    let best = i;
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      current[j] = Math.min(
        previous[j] + 1,
        current[j - 1] + 1,
        previous[j - 1] + cost
      );
      best = Math.min(best, current[j]);
    }
    if (best > max) return false;
    previous = current;
  }
  return previous[b.length] <= max;
}

function allowedTypos(word: string): number {
  // One wrong character changes the meaning of a Japanese word.
  if (!/^[a-z0-9]+$/.test(word)) return 0;
  if (word.length >= MIN_LENGTH_TWO_TYPOS) return 2;
  return word.length >= MIN_LENGTH_ONE_TYPO ? 1 : 0;
}

function matchesWithTypos(word: string, titleWords: string[]): boolean {
  const typos = allowedTypos(word);
  return titleWords.some(
    (titleWord) =>
      titleWord.startsWith(word) ||
      (typos > 0 &&
        (withinEdits(word, titleWord, typos) ||
          // The user can still be typing the word.
          withinEdits(word, titleWord.slice(0, word.length), typos)))
  );
}

/** Scores one normalized title against a normalized query, from 0 to 1. */
function scoreTitle(query: string, title: string): number {
  if (!title) return NO_TITLE_MATCH;
  const compactQuery = query.replace(/ /g, '');
  const compactTitle = title.replace(/ /g, '');
  if (compactQuery === compactTitle) return 1;

  // Short titles rank first among equal matches.
  const coverage =
    Math.min(compactQuery.length / compactTitle.length, 1) * 0.09;
  if (compactTitle.startsWith(compactQuery)) return 0.85 + coverage;
  if (` ${title}`.includes(` ${query}`)) return 0.75 + coverage;
  if (compactTitle.includes(compactQuery)) return 0.65 + coverage;

  const queryWords = query.split(' ');
  if (queryWords.every((word) => title.includes(word))) return 0.5 + coverage;
  const titleWords = title.split(' ');
  if (queryWords.every((word) => matchesWithTypos(word, titleWords))) {
    return 0.4 + coverage;
  }
  return NO_TITLE_MATCH;
}

/** Returns the best score of all titles of one item, from 0 (no match) to 1 (equal). */
export function scoreTitles(
  query: string,
  titles: Array<string | null | undefined>
): number {
  const normalizedQuery = normalizeTitle(query);
  if (!normalizedQuery) return NO_TITLE_MATCH;
  return titles.reduce<number>(
    (best, title) =>
      title
        ? Math.max(best, scoreTitle(normalizedQuery, normalizeTitle(title)))
        : best,
    NO_TITLE_MATCH
  );
}
