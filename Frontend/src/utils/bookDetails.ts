import type { SearchResultType } from '../types';

/** The text that tells books with the same title apart, such as "Michael Spivak · 670 pages". */
export function bookDetails(book: Pick<SearchResultType, 'authors' | 'pageCount'>) {
  return [book.authors?.join(', '), book.pageCount && `${book.pageCount} pages`].filter(Boolean).join(' · ');
}
