import type { IMediaDocument } from '../types';
import { getMediaDisplayTitle } from './mediaTitle';

/** The pages that the tier list app knows. It finds the cover with them. */
function pageOf({ type, contentId }: IMediaDocument): string | null {
  if (type === 'vn') return /^v\d+$/.test(contentId) ? `https://vndb.org/${contentId}` : null;
  if (!/^\d+$/.test(contentId)) return null;
  // AniList calls a movie an anime, and a light novel a manga.
  if (type === 'anime' || type === 'movie') return `https://anilist.co/anime/${contentId}`;
  if (type === 'manga' || type === 'light-novel') return `https://anilist.co/manga/${contentId}`;
  return null;
}

const escaped = (text: string) => text.replace(/\s+/g, ' ').replace(/[\\[\]*_`]/g, '\\$&');

/**
 * The scored titles as Markdown for the import of the VN tier list app, the best first. They come without
 * a tier, because the app places them by the lowest score that the owner sets for each tier.
 */
export function tierListText(media: IMediaDocument[]): { text: string; count: number } {
  const scored = media.filter((item) => item.score).sort((a, b) => b.score! - a.score!);
  const lines = scored.map((item) => {
    const [title, page] = [escaped(getMediaDisplayTitle(item)), pageOf(item)];
    return `- ${page ? `[${title}](${page})` : title} - ${item.score}`;
  });
  return { text: ['# My scores', '', '## Unranked', '', ...lines, ''].join('\n'), count: scored.length };
}
