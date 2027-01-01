import type { INotePage, TheoryState } from '../api/notesApi';

/** Makes names comparable: letter case, full-width forms, and katakana or hiragana do not matter. */
export const foldName = (text: string) =>
  text
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[ァ-ヶ]/g, (letter) => String.fromCharCode(letter.charCodeAt(0) - 0x60));

/** The value of the category filter for the pages that have none. */
export const NO_CATEGORY = 'none';

type Searched = Pick<INotePage, 'name' | 'names' | 'text' | 'category'>;

/** The theories of a list by their state. Null when the list has other pages too, or none. */
export function countStates(pages: { state?: TheoryState | null }[]): Record<TheoryState, number> | null {
  const counts = { open: 0, confirmed: 0, wrong: 0 };
  for (const { state } of pages) {
    if (!state) return null;
    counts[state] += 1;
  }
  return pages.length ? counts : null;
}

/** The pages of one category, or of all with null, that have a text in a name or in their note. */
export function filterPages<Page extends Searched>(pages: Page[], category: string | null, search: string): Page[] {
  const wanted = foldName(search.trim());
  return pages.filter(
    (page) =>
      (category === null || (page.category?.id ?? NO_CATEGORY) === category) &&
      (!wanted || [page.name, ...page.names, page.text].some((text) => foldName(text).includes(wanted))),
  );
}
