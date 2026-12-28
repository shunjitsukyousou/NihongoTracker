import type { IMediaPage } from '../types';
import { igdbLink } from './igdbLink';
import { isOwnTitle } from './ownTitles';

export interface TitleLink {
  name: string;
  url: string;
}

/** The pages of a title on other sites. */
export function titleLinks(media: IMediaPage): TitleLink[] {
  const { type, contentId } = media;
  if (isOwnTitle(contentId)) return media.link ? [{ name: 'Open the page', url: media.link }] : [];
  const links: TitleLink[] = [];
  const add = (name: string, url: string | null) => {
    if (url) links.push({ name, url });
  };
  const after = (prefix: string) => (contentId.startsWith(prefix) ? contentId.slice(prefix.length) : null);

  const isOnAniList = /^\d+$/.test(contentId);
  if (isOnAniList && (type === 'anime' || type === 'movie')) add('AniList', `https://anilist.co/anime/${contentId}`);
  if (isOnAniList && (type === 'manga' || type === 'light-novel')) add('AniList', `https://anilist.co/manga/${contentId}`);
  if (type === 'vn' && /^v\d+$/.test(contentId)) add('VNDB', `https://vndb.org/${contentId}`);
  if (type === 'game') add('IGDB', igdbLink(media));
  if (type === 'video') add('YouTube', `https://www.youtube.com/channel/${contentId}`);
  const [show, volume, work] = [after('tvmaze-'), after('gbooks-'), after('olib-')];
  if (show) add('TVmaze', `https://www.tvmaze.com/shows/${show}`);
  if (volume) add('Google Books', `https://books.google.com/books?id=${volume}`);
  if (work) add('Open Library', `https://openlibrary.org/works/${work}`);
  const deck = media.jiten?.mainDeck.deckId;
  if (deck) add('Jiten', `https://jiten.moe/decks/media/${deck}/detail`);
  return links;
}
