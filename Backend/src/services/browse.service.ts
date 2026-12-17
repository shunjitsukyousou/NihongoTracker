import { Types } from 'mongoose';
import Log from '../models/log.model.js';
import MediaReview from '../models/mediaReview.model.js';
import { MediaBase } from '../models/media.model.js';
import { IMediaDocument } from '../types.js';
import {
  getCachedMedia,
  getPopularity,
  listCatalogue,
  mediaKey,
} from './mediaCache.js';
import { searchAllMedia } from './mediaLookup.js';
import { TwinFinder } from './searchJiten.js';

type MediaType = IMediaDocument['type'];

export const BROWSE_MEDIA_TYPES: MediaType[] = [
  'anime',
  'manga',
  'light-novel',
  'vn',
  'game',
  'movie',
  'tv show',
  'book',
];

export const BROWSE_SORTS = [
  'relevance',
  'trending',
  'popular',
  'rated',
  'easiest',
  'hardest',
] as const;
export type BrowseSort = (typeof BROWSE_SORTS)[number];

export const BROWSE_DEFAULT_LIMIT = 24;
export const BROWSE_MAX_LIMIT = 48;
export const BROWSE_MAX_PAGE = 50;
export const BROWSE_MAX_GENRES = 5;
export const BROWSE_MIN_YEAR = 1900;
export const BROWSE_JITEN_MAX = 5;

const TRENDING_WINDOW_DAYS = 7;
const POPULAR_WINDOW_DAYS = 365;
const TRENDING_CACHE_TTL_MS = 60 * 60 * 1000;
const POPULAR_CACHE_TTL_MS = 6 * 60 * 60 * 1000;
const RANKING_MAX_ENTRIES = 5000;
const GENRES_LIMIT = 80;

export interface BrowseFilters {
  q?: string;
  types: MediaType[];
  genres: string[];
  year?: number;
  minJiten?: number;
  maxJiten?: number;
  sort: BrowseSort;
  page: number;
  limit: number;
}

export interface BrowseViewer {
  _id: Types.ObjectId;
  settings?: { hideAdultFromSearch?: boolean } | null;
}

export interface BrowseItem {
  contentId: string;
  type: MediaType;
  title: IMediaDocument['title'];
  contentImage: string | null;
  coverImage: string | null;
  isAdult: boolean;
  isAdultImage: boolean;
  jitenDifficulty: number | null;
  genres: string[];
  year: number | null;
  /** Distinct public loggers in the last year. */
  readers: number;
  /** Distinct public loggers in the last 7 days. */
  trendingReaders: number;
  rating: number | null;
  reviewCount: number;
}

export interface BrowseResult {
  items: BrowseItem[];
  page: number;
  hasMore: boolean;
}

type RankingMap = Map<string, number>;

interface CachedRanking {
  expiresAt: number;
  value: RankingMap;
}

const rankingCache = new Map<string, CachedRanking>();
const rankingRequests = new Map<string, Promise<RankingMap>>();

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function parseBrowseTypes(value: unknown): MediaType[] {
  if (typeof value !== 'string') return [];
  const types = value
    .split(',')
    .map((part) => part.trim())
    .filter((part): part is MediaType =>
      (BROWSE_MEDIA_TYPES as string[]).includes(part)
    );
  return [...new Set(types)];
}

export function parseBrowseGenres(value: unknown): string[] {
  if (typeof value !== 'string') return [];
  const genres = value
    .split(',')
    .map((part) => part.trim())
    .filter((part) => part.length > 0 && part.length <= 60);
  return [...new Set(genres)].slice(0, BROWSE_MAX_GENRES);
}

export function parseBrowseYear(value: unknown): number | undefined {
  const parsed = Number(value);
  if (!Number.isInteger(parsed)) return undefined;
  const maxYear = new Date().getUTCFullYear() + 2;
  if (parsed < BROWSE_MIN_YEAR || parsed > maxYear) return undefined;
  return parsed;
}

export function parseBrowseJiten(value: unknown): number | undefined {
  if (value === undefined || value === null || value === '') return undefined;
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return undefined;
  return Math.round(clamp(parsed, 0, BROWSE_JITEN_MAX) * 100) / 100;
}

/** A search orders by relevance by default. Other browsing orders by popularity. */
export function parseBrowseSort(value: unknown, hasQuery: boolean): BrowseSort {
  const fallback: BrowseSort = hasQuery ? 'relevance' : 'popular';
  if (!(BROWSE_SORTS as readonly unknown[]).includes(value)) return fallback;
  if (value === 'relevance' && !hasQuery) return fallback;
  return value as BrowseSort;
}

export function parseBrowsePage(value: unknown): number {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 1) return 1;
  return Math.min(Math.floor(parsed), BROWSE_MAX_PAGE);
}

export function parseBrowseLimit(value: unknown): number {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 1) return BROWSE_DEFAULT_LIMIT;
  return Math.min(Math.floor(parsed), BROWSE_MAX_LIMIT);
}

export function mediaYear(media: {
  airingStartDate?: Date | null;
  releaseYear?: number | null;
  publishedDate?: string | null;
}): number | null {
  if (media.airingStartDate) {
    const date = new Date(media.airingStartDate);
    if (!Number.isNaN(date.getTime())) return date.getUTCFullYear();
  }
  if (typeof media.releaseYear === 'number') return media.releaseYear;
  const published = /^(\d{4})/.exec(media.publishedDate ?? '');
  return published ? Number(published[1]) : null;
}

async function cachedRanking(
  key: string,
  ttlMs: number,
  load: () => Promise<RankingMap>
): Promise<RankingMap> {
  const cached = rankingCache.get(key);
  if (cached && cached.expiresAt > Date.now()) return cached.value;
  let request = rankingRequests.get(key);
  if (!request) {
    request = load()
      .then((value) => {
        rankingCache.set(key, { expiresAt: Date.now() + ttlMs, value });
        return value;
      })
      .finally(() => rankingRequests.delete(key));
    rankingRequests.set(key, request);
  }
  return request;
}

/** Distinct users with public logs per media ID, most logged first. */
async function loadLoggers(windowDays: number): Promise<RankingMap> {
  const cutoff = new Date(Date.now() - windowDays * 24 * 60 * 60 * 1000);
  const rows = await Log.aggregate<{ _id: string; users: number }>([
    {
      $match: {
        date: { $gte: cutoff },
        mediaId: { $nin: [null, ''] },
        private: { $ne: true },
      },
    },
    { $group: { _id: { mediaId: '$mediaId', user: '$user' } } },
    { $group: { _id: '$_id.mediaId', users: { $sum: 1 } } },
    { $sort: { users: -1, _id: 1 } },
    { $limit: RANKING_MAX_ENTRIES },
  ]).allowDiskUse(true);
  return new Map(rows.map((row) => [row._id, row.users]));
}

function getTrendingLoggers(): Promise<RankingMap> {
  return cachedRanking('trending', TRENDING_CACHE_TTL_MS, () =>
    loadLoggers(TRENDING_WINDOW_DAYS)
  );
}

function getPopularLoggers(): Promise<RankingMap> {
  return cachedRanking('popular', POPULAR_CACHE_TTL_MS, () =>
    loadLoggers(POPULAR_WINDOW_DAYS)
  );
}

export function resetBrowseCaches(): void {
  rankingCache.clear();
  rankingRequests.clear();
}

const ITEM_FIELDS =
  'contentId type title contentImage coverImage isAdult isAdultImage jitenDifficulty genres airingStartDate releaseYear publishedDate';

type BrowseMedia = Pick<
  IMediaDocument,
  | 'contentId'
  | 'type'
  | 'title'
  | 'contentImage'
  | 'coverImage'
  | 'isAdult'
  | 'isAdultImage'
  | 'jitenDifficulty'
  | 'genres'
  | 'airingStartDate'
  | 'releaseYear'
  | 'publishedDate'
>;

async function loadReviewStats(
  contentIds: string[]
): Promise<Map<string, { average: number; count: number }>> {
  if (!contentIds.length) return new Map();
  const rows = await MediaReview.aggregate<{
    _id: string;
    average: number;
    count: number;
  }>([
    { $match: { mediaContentId: { $in: contentIds }, rating: { $gte: 0.5 } } },
    {
      $group: {
        _id: '$mediaContentId',
        average: { $avg: '$rating' },
        count: { $sum: 1 },
      },
    },
  ]);
  return new Map(
    rows.map((row) => [row._id, { average: row.average, count: row.count }])
  );
}

interface BrowseCandidate {
  media: BrowseMedia;
  /** Match with the search text. */
  relevance: number;
  popularity: number;
  trending: number | null;
  /** Average of AniList or VNDB, from 0 to 100. */
  sourceRating: number | null;
}

/**
 * Titles that Browse can show: stored media and the catalogue.
 * A search also reads the live sources.
 */
async function loadCandidates(
  types: MediaType[],
  query: string | undefined
): Promise<BrowseCandidate[]> {
  const found = new Map<string, { media: BrowseMedia; relevance: number }>();
  if (query) {
    for (const { media, score } of await searchAllMedia(types, query)) {
      found.set(mediaKey(media.type, media.contentId), { media, relevance: score });
    }
  }
  const stored = await MediaBase.find({ type: { $in: types } })
    .select(ITEM_FIELDS)
    .lean<BrowseMedia[]>();
  const known = new Set<string>();
  const add = (media: BrowseMedia) => {
    const key = mediaKey(media.type, media.contentId);
    if (known.has(key)) return;
    known.add(key);
    const match = found.get(key);
    // Stored media and the catalogue have more details than a live search result.
    if (match) match.media = media;
    else if (!query) found.set(key, { media, relevance: 0 });
  };
  stored.forEach(add);
  const twins = new TwinFinder();
  stored.forEach((media) => twins.add(media));
  listCatalogue(types).forEach(({ media }) => {
    if (!twins.hasTwin(media)) add(media);
  });

  return [...found.values()].map(({ media, relevance }) => {
    const cached = getCachedMedia(media.type, media.contentId);
    return {
      media,
      relevance,
      popularity: getPopularity(media.type, media.contentId),
      trending: cached?.trending ?? null,
      sourceRating: cached?.rating ?? null,
    };
  });
}

function matchesFilters(
  media: BrowseMedia,
  filters: BrowseFilters,
  hidesAdult: boolean
): boolean {
  const difficulty = media.jitenDifficulty;
  const needsDifficulty =
    filters.minJiten !== undefined ||
    filters.maxJiten !== undefined ||
    filters.sort === 'easiest' ||
    filters.sort === 'hardest';
  if (hidesAdult && media.isAdult) return false;
  if (!filters.genres.every((genre) => media.genres?.includes(genre))) return false;
  if (filters.year !== undefined && mediaYear(media) !== filters.year) return false;
  if (!needsDifficulty) return true;
  return (
    typeof difficulty === 'number' &&
    difficulty >= (filters.minJiten ?? 0) &&
    difficulty <= (filters.maxJiten ?? Number.POSITIVE_INFINITY)
  );
}

const byPopularity = (a: BrowseCandidate, b: BrowseCandidate) =>
  b.popularity - a.popularity ||
  a.media.contentId.localeCompare(b.media.contentId);

const COMPARE: Record<
  BrowseSort,
  (a: BrowseCandidate, b: BrowseCandidate) => number
> = {
  relevance: (a, b) => b.relevance - a.relevance || byPopularity(a, b),
  trending: (a, b) =>
    (a.trending ?? Infinity) - (b.trending ?? Infinity) || byPopularity(a, b),
  popular: byPopularity,
  rated: (a, b) =>
    (b.sourceRating ?? 0) - (a.sourceRating ?? 0) || byPopularity(a, b),
  easiest: (a, b) =>
    (a.media.jitenDifficulty ?? 0) - (b.media.jitenDifficulty ?? 0) ||
    byPopularity(a, b),
  hardest: (a, b) =>
    (b.media.jitenDifficulty ?? 0) - (a.media.jitenDifficulty ?? 0) ||
    byPopularity(a, b),
};

export async function browseMedia(
  filters: BrowseFilters,
  viewer: BrowseViewer | null
): Promise<BrowseResult> {
  const types = filters.types.length ? filters.types : BROWSE_MEDIA_TYPES;
  const offset = (filters.page - 1) * filters.limit;
  const query = filters.q?.trim();
  // Visitors without an account never see adult titles.
  const hidesAdult = !viewer || viewer.settings?.hideAdultFromSearch === true;

  const [candidates, trending, popular] = await Promise.all([
    loadCandidates(types, query),
    getTrendingLoggers(),
    getPopularLoggers(),
  ]);
  const matches = candidates
    .filter(({ media }) => matchesFilters(media, filters, hidesAdult))
    // Without a search, these sorts show only titles that have a rank.
    .filter((item) => {
      if (query) return true;
      if (filters.sort === 'trending') return item.trending !== null;
      if (filters.sort === 'rated') return item.sourceRating !== null;
      return true;
    })
    .sort(COMPARE[filters.sort]);
  const page = matches.slice(offset, offset + filters.limit);

  const reviews = await loadReviewStats(page.map(({ media }) => media.contentId));
  return {
    page: filters.page,
    hasMore:
      matches.length > offset + filters.limit && filters.page < BROWSE_MAX_PAGE,
    items: page.map(({ media, sourceRating }) => {
      const review = reviews.get(media.contentId);
      // Show the user's own rating first. The source rating uses the same five stars.
      const rating = review?.average ?? (sourceRating === null ? null : sourceRating / 20);
      return {
        contentId: media.contentId,
        type: media.type,
        title: media.title,
        contentImage: media.contentImage ?? null,
        coverImage: media.coverImage ?? null,
        isAdult: Boolean(media.isAdult),
        isAdultImage: Boolean(media.isAdultImage),
        jitenDifficulty:
          typeof media.jitenDifficulty === 'number' ? media.jitenDifficulty : null,
        genres: (media.genres ?? []).slice(0, 3),
        year: mediaYear(media),
        readers: popular.get(media.contentId) ?? 0,
        trendingReaders: trending.get(media.contentId) ?? 0,
        rating: rating === null ? null : Math.round(rating * 10) / 10,
        reviewCount: review?.count ?? 0,
      };
    }),
  };
}

/** Most common genres of the media types. */
export async function getBrowseGenres(types: MediaType[]): Promise<string[]> {
  const selected = types.length ? types : BROWSE_MEDIA_TYPES;
  const counts = new Map<string, number>();
  for (const { media } of await loadCandidates(selected, undefined)) {
    for (const genre of media.genres ?? []) {
      counts.set(genre, (counts.get(genre) ?? 0) + 1);
    }
  }
  return [...counts]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, GENRES_LIMIT)
    .map(([genre]) => genre)
    .sort((a, b) => a.localeCompare(b));
}
