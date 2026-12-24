import type { IMediaDocument } from '../types';

/** The page of a game on IGDB. Its address has a name that the title does not always give. */
export function igdbLink(media: Pick<IMediaDocument, 'contentId' | 'title' | 'igdbUrl'>): string | null {
  // Games of Jiten have no known page on IGDB.
  if (!media.contentId.startsWith('igdb-')) return null;
  if (media.igdbUrl) return media.igdbUrl;
  const { contentTitleEnglish, contentTitleNative, contentTitleRomaji } = media.title;
  const name = contentTitleEnglish || contentTitleNative || contentTitleRomaji;
  return name ? `https://www.igdb.com/search?q=${encodeURIComponent(name)}` : null;
}
