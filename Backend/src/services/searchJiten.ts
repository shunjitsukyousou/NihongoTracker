import axios from 'axios';
import type { IMediaDocument } from '../types.js';
import {
  JITEN_ID_PREFIX,
  externalIdFromLinkUrl,
  fetchJitenDeckDetail,
  jitenDeckIdOf,
  type IJitenDeckLink,
} from './jiten.js';
import type { CachedMedia } from './mediaCache.js';
import { normalizeTitle } from './search/titleMatch.js';

/**
 * Books, TV shows, games, and live-action movies from Jiten. No other free
 * source ranks them by popularity. Jiten data is licensed under CC BY-SA 4.0.
 */

export type JitenMediaType = 'book' | 'tv show' | 'game' | 'movie';

/** Values of the Jiten MediaType enum. Novel, NonFiction, and WebNovel are books here. */
const JITEN_MEDIA_TYPES: Record<JitenMediaType, number[]> = {
  book: [4, 5, 8],
  'tv show': [2],
  game: [6],
  movie: [3],
};
const LINK_ANILIST = 4;
const LINK_GOOGLE_BOOKS = 6;
const GENRE_ADULT_ONLY = 18;
const GENRES: Record<number, string> = {
  1: 'Action',
  2: 'Adventure',
  3: 'Comedy',
  4: 'Drama',
  5: 'Ecchi',
  6: 'Fantasy',
  7: 'Horror',
  8: 'Mecha',
  9: 'Music',
  10: 'Mystery',
  11: 'Psychological',
  12: 'Romance',
  13: 'Sci-Fi',
  14: 'Slice of Life',
  15: 'Sports',
  16: 'Supernatural',
  17: 'Thriller',
};

const PAGE_SIZE = 50;
const PAGES_PER_TYPE = 10;
// Jiten allows 120 requests per minute.
const SPACING_MS = 1000;
const TIMEOUT_MS = 30_000;

export interface JitenDeckItem {
  deckId: number;
  mediaType: number;
  originalTitle: string;
  romajiTitle?: string | null;
  englishTitle?: string | null;
  description?: string | null;
  coverName?: string | null;
  releaseDate?: string | null;
  characterCount?: number;
  difficultyRaw?: number;
  externalRating?: number;
  isTrending?: boolean;
  childrenDeckCount?: number;
  runtimeSeconds?: number | null;
  medianChildRuntimeSeconds?: number | null;
  genres?: number[];
  aliases?: string[];
  links?: IJitenDeckLink[] | null;
}

function typeOfDeck(deck: JitenDeckItem): JitenMediaType | null {
  // AniList has this title as a light novel, anime, or anime movie.
  if (deck.links?.some((link) => link.linkType === LINK_ANILIST)) return null;
  const types = Object.keys(JITEN_MEDIA_TYPES) as JitenMediaType[];
  return (
    types.find((type) => JITEN_MEDIA_TYPES[type].includes(deck.mediaType)) ?? null
  );
}

/** Books keep their Google Books ID, so a search finds the same title. */
function contentIdOf(deck: JitenDeckItem, type: JitenMediaType): string {
  if (type === 'book') {
    for (const link of deck.links ?? []) {
      if (link.linkType !== LINK_GOOGLE_BOOKS) continue;
      const id = /[?&]id=([\w-]+)/.exec(link.url)?.[1] ?? externalIdFromLinkUrl(link.url);
      if (id && /^[\w-]{12}$/.test(id)) return `gbooks-${id}`;
    }
  }
  return `${JITEN_ID_PREFIX}${deck.deckId}`;
}

const toMinutes = (seconds: number | null | undefined) =>
  seconds ? Math.round(seconds / 60) : undefined;

export function jitenDeckToDocument(
  deck: JitenDeckItem,
  type: JitenMediaType
): IMediaDocument {
  const year = Number(deck.releaseDate?.slice(0, 4));
  // Jiten uses the year 1 for an unknown date.
  const isDated = year > 1000;
  return {
    contentId: contentIdOf(deck, type),
    type,
    title: {
      contentTitleNative: deck.originalTitle,
      contentTitleRomaji: deck.romajiTitle || undefined,
      contentTitleEnglish: deck.englishTitle || undefined,
    },
    contentImage: deck.coverName?.startsWith('https://') ? deck.coverName : undefined,
    description: deck.description
      ? [{ description: deck.description, language: 'eng' }]
      : [],
    genres: (deck.genres ?? []).flatMap((genre) => GENRES[genre] ?? []),
    synonyms: deck.aliases ?? [],
    isAdult: deck.genres?.includes(GENRE_ADULT_ONLY) ?? false,
    releaseYear: isDated ? year : null,
    ...(type === 'book' && isDated && { publishedDate: deck.releaseDate?.slice(0, 10) }),
    ...(type === 'tv show' && {
      episodes: deck.childrenDeckCount || undefined,
      episodeDuration: toMinutes(deck.medianChildRuntimeSeconds),
    }),
    ...(type === 'movie' && { runtime: toMinutes(deck.runtimeSeconds) }),
    jitenDeckId: deck.deckId,
    jitenDifficulty:
      typeof deck.difficultyRaw === 'number' && deck.difficultyRaw >= 0
        ? deck.difficultyRaw
        : null,
  };
}

async function requestDecks(
  params: Record<string, unknown>
): Promise<{ decks: JitenDeckItem[]; total: number }> {
  const url = process.env.JITEN_API_URL;
  if (!url) return { decks: [], total: 0 };
  const { data } = await axios.get<{ data: JitenDeckItem[]; totalItems: number }>(
    `${url}/media-deck/get-media-decks`,
    { params, timeout: TIMEOUT_MS }
  );
  return { decks: data.data ?? [], total: data.totalItems ?? 0 };
}

export async function searchJiten(
  type: JitenMediaType,
  query: string
): Promise<IMediaDocument[]> {
  const pages = await Promise.all(
    JITEN_MEDIA_TYPES[type].map((mediaType) =>
      requestDecks({ mediaType, titleFilter: query, limit: 20 })
    )
  );
  return pages
    .flatMap(({ decks }) => decks)
    .filter((deck) => typeOfDeck(deck) === type)
    .map((deck) => jitenDeckToDocument(deck, type));
}

export async function getJitenMedia(
  type: JitenMediaType,
  contentId: string
): Promise<IMediaDocument | null> {
  const deckId = jitenDeckIdOf(contentId);
  if (deckId === null) return null;
  const detail = await fetchJitenDeckDetail(deckId);
  const deck = detail?.data.mainDeck;
  return deck && JITEN_MEDIA_TYPES[type].includes(deck.mediaType)
    ? {
        ...jitenDeckToDocument(deck as JitenDeckItem, type),
        contentId,
      }
    : null;
}

/** The most popular titles of each type, for the catalogue. */
export async function getJitenCatalogue(): Promise<CachedMedia[]> {
  const entries: CachedMedia[] = [];
  for (const [type, mediaTypes] of Object.entries(JITEN_MEDIA_TYPES) as [
    JitenMediaType,
    number[],
  ][]) {
    for (const mediaType of mediaTypes) {
      for (let page = 0; page < PAGES_PER_TYPE; page += 1) {
        const offset = page * PAGE_SIZE;
        const { decks, total } = await requestDecks({
          mediaType,
          sortBy: 'popularity',
          offset,
          limit: PAGE_SIZE,
        });
        decks.forEach((deck, index) => {
          if (typeOfDeck(deck) !== type) return;
          const rank = offset + index;
          const media = jitenDeckToDocument(deck, type);
          entries.push({
            media,
            catalogue: 'jiten',
            votes: 1_000_000 - rank,
            rating: deck.externalRating || null,
            ...(deck.isTrending && { trending: rank }),
            // Google Books has more details, such as the page count.
            partial: media.contentId.startsWith('gbooks-'),
          });
        });
        await new Promise((resolve) => {
          setTimeout(resolve, SPACING_MS);
        });
        if (offset + PAGE_SIZE >= total) break;
      }
    }
  }
  return entries;
}

type TitledMedia = Pick<IMediaDocument, 'contentId' | 'type' | 'title' | 'releaseYear'>;

/**
 * Finds the same work under the ID of another source, such as a TV show from
 * Jiten and from TVmaze. Two IDs would split the logs of one work.
 * Only Jiten IDs are compared, because one book has many editions on Google Books.
 */
export class TwinFinder {
  private known = new Map<string, TitledMedia[]>();

  add(media: TitledMedia) {
    const key = TwinFinder.key(media);
    this.known.set(key, [...(this.known.get(key) ?? []), media]);
  }

  hasTwin(media: TitledMedia): boolean {
    return (this.known.get(TwinFinder.key(media)) ?? []).some(
      (other) =>
        other.contentId !== media.contentId &&
        (jitenDeckIdOf(media.contentId) !== null ||
          jitenDeckIdOf(other.contentId) !== null) &&
        // A remake has the same title but another year.
        (!media.releaseYear ||
          !other.releaseYear ||
          Math.abs(media.releaseYear - other.releaseYear) <= 1)
    );
  }

  private static key(media: TitledMedia) {
    const title = normalizeTitle(media.title?.contentTitleNative ?? '');
    return `${media.type}:${title.replace(/ /g, '')}`;
  }
}
