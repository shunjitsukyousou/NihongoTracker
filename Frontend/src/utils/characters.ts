import { isOwnTitle } from './ownTitles';

const TYPES = ['vn', 'anime', 'movie', 'manga', 'light-novel'];

/** Whether a source has the characters of a title: VNDB, or AniList, where each ID is a number. */
export function hasCharacters(type?: string, contentId?: string): boolean {
  if (!type || !contentId || !TYPES.includes(type) || isOwnTitle(contentId)) return false;
  return type === 'vn' || /^\d+$/.test(contentId);
}
