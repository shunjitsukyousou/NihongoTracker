import { MediaBase } from '../models/media.model.js';
import type { IMediaDocument } from '../types.js';
import { ExpiringCache } from './expiringCache.js';
import { fetchJitenDifficulty, jitenDeckIdOf } from './jiten.js';
import {
  getCachedMedia,
  listCatalogue,
  mediaKey,
  rememberMedia,
} from './mediaCache.js';
import { NO_TITLE_MATCH } from './search/titleMatch.js';
import {
  scoreMedia,
  searchStoredMedia,
  type ScoredMedia,
} from './search/storedSearch.js';
import { searchAnilist } from './searchAnilist.js';
import { getGoogleBook, searchGoogleBooks } from './searchGoogleBooks.js';
import { getIgdbGame, searchIgdb } from './searchIgdb.js';
import {
  TwinFinder,
  getJitenMedia,
  searchJiten,
  type JitenMediaType,
} from './searchJiten.js';
import { getTvmazeShow, searchTvmaze } from './searchTvmaze.js';
import { getVndbVns, searchVndb } from './searchVndb.js';

type MediaType = IMediaDocument['type'];

const CACHE_TTL_MS = 10 * 60 * 1000;
const CACHE_MAX_ENTRIES = 1000;
// A live result can match a title that the app does not see, so it still gets a score.
const LIVE_RESULT_MIN_SCORE = 0.3;
// Stored media come before live results with an equal match.
const STORED_BONUS = 0.05;

export const SEARCHABLE_TYPES: readonly MediaType[] = [
  'anime',
  'manga',
  'light-novel',
  'vn',
  'movie',
  'game',
  'book',
  'tv show',
];

const searchCache = new ExpiringCache<Promise<IMediaDocument[]>>(
  CACHE_TTL_MS,
  CACHE_MAX_ENTRIES
);
const recentMedia = new ExpiringCache<IMediaDocument>(
  CACHE_TTL_MS,
  CACHE_MAX_ENTRIES
);
// IDs that no source knows, so a list does not ask for them again each time.
const unknownMedia = new ExpiringCache<true>(CACHE_TTL_MS, CACHE_MAX_ENTRIES);

export function resetMediaLookupCache() {
  searchCache.clear();
  recentMedia.clear();
  unknownMedia.clear();
}

function anilistId(contentId: string): number | null {
  return /^\d+$/.test(contentId) ? Number(contentId) : null;
}

/** AniList calls a movie an anime. The app stores movies as their own type. */
export function asMovie(media: IMediaDocument): IMediaDocument {
  return { ...media, type: 'movie', runtime: media.episodeDuration };
}

/** Joins two sources. One source can fail, but not both. */
async function combine(
  ...requests: Promise<IMediaDocument[]>[]
): Promise<IMediaDocument[]> {
  const results = await Promise.allSettled(requests);
  const failure = results.find((result) => result.status === 'rejected');
  if (failure && results.every((result) => result.status === 'rejected')) {
    throw (failure as PromiseRejectedResult).reason;
  }
  return results.flatMap((result) =>
    result.status === 'fulfilled' ? result.value : []
  );
}

async function querySource(
  type: MediaType,
  query: string
): Promise<IMediaDocument[]> {
  switch (type) {
    case 'anime':
      return searchAnilist({ search: query, type: 'ANIME' });
    case 'movie':
      return combine(
        searchAnilist({ search: query, type: 'ANIME', format: 'MOVIE' }).then(
          (movies) => movies.map(asMovie)
        ),
        searchJiten('movie', query)
      );
    case 'manga':
      return (await searchAnilist({ search: query, type: 'MANGA' })).filter(
        (media) => media.type === 'manga'
      );
    case 'light-novel':
      return searchAnilist({ search: query, type: 'MANGA', format: 'NOVEL' });
    case 'vn':
      return searchVndb(query);
    case 'game':
      // IGDB needs keys. Jiten finds the games that it analyzed.
      return combine(
        searchJiten('game', query),
        process.env.IGDB_CLIENT_ID && process.env.IGDB_CLIENT_SECRET
          ? searchIgdb(query)
          : Promise.resolve([])
      );
    case 'book':
      return searchGoogleBooks(query);
    case 'tv show':
      return combine(searchJiten('tv show', query), searchTvmaze(query));
    default:
      return [];
  }
}

/** Searches the live source of a type. A source that fails gives no results. */
async function searchLive(
  type: MediaType,
  query: string
): Promise<IMediaDocument[]> {
  const key = mediaKey(type, query.trim().toLowerCase());
  const cached = searchCache.get(key);
  if (cached) return cached;

  const request = querySource(type, query.trim()).then((results) => {
    results.forEach((media) =>
      recentMedia.set(mediaKey(media.type, media.contentId), media)
    );
    return results;
  });
  searchCache.set(key, request);
  try {
    return await request;
  } catch (error) {
    searchCache.set(key, Promise.resolve([]));
    console.warn(
      `Live ${type} search failed:`,
      error instanceof Error ? error.message : error
    );
    return [];
  }
}

/**
 * Searches stored media and the live sources, best match first.
 * This function does not store the live results.
 */
export async function searchAllMedia(
  types: readonly MediaType[],
  query: string
): Promise<ScoredMedia[]> {
  const [stored, ...live] = await Promise.all([
    searchStoredMedia(types, query),
    ...types.map((type) => searchLive(type, query)),
  ]);
  const seen = new Set(
    stored.map(({ media }) => mediaKey(media.type, media.contentId))
  );
  const twins = new TwinFinder();
  stored.forEach(({ media }) => twins.add(media));
  const results = stored.map(({ media, score }) => ({
    media,
    score: score + STORED_BONUS,
  }));
  // The cache also finds popular titles when a source is not available.
  const cached = listCatalogue(types)
    .map((entry) => entry.media)
    .filter((media) => scoreMedia(query, media) > NO_TITLE_MATCH);
  // Browse shows the cached titles, so a search prefers their IDs.
  const jitenTitles = cached.filter(
    (media) => jitenDeckIdOf(media.contentId) !== null
  );
  for (const media of [...jitenTitles, ...live.flat(), ...cached]) {
    const key = mediaKey(media.type, media.contentId);
    if (seen.has(key) || twins.hasTwin(media)) continue;
    seen.add(key);
    twins.add(media);
    results.push({
      media,
      score: Math.max(scoreMedia(query, media), LIVE_RESULT_MIN_SCORE),
    });
  }
  return results.sort((a, b) => b.score - a.score);
}

async function fetchMedia(
  type: MediaType,
  contentId: string
): Promise<IMediaDocument | null> {
  if (jitenDeckIdOf(contentId) !== null) {
    return ['book', 'tv show', 'game', 'movie'].includes(type)
      ? getJitenMedia(type as JitenMediaType, contentId)
      : null;
  }
  switch (type) {
    case 'anime':
    case 'movie':
    case 'manga':
    case 'light-novel': {
      const id = anilistId(contentId);
      if (id === null) return null;
      const isVideo = type === 'anime' || type === 'movie';
      const [media] = await searchAnilist({
        ids: [id],
        type: isVideo ? 'ANIME' : 'MANGA',
        format: type === 'movie' ? 'MOVIE' : null,
      });
      if (!media) return null;
      return type === 'movie' ? asMovie(media) : { ...media, type };
    }
    case 'vn':
      return /^v\d+$/.test(contentId)
        ? ((await getVndbVns([contentId]))[0] ?? null)
        : null;
    case 'game': {
      const id = Number(contentId.replace(/^igdb-/, ''));
      return Number.isInteger(id) && id > 0 ? getIgdbGame(id) : null;
    }
    case 'tv show':
      return getTvmazeShow(contentId);
    case 'book':
      return contentId.startsWith('gbooks-') ? getGoogleBook(contentId) : null;
    default:
      return null;
  }
}

/** Reads one media from its live source. This function does not store it. */
export async function lookupMedia(
  type: string,
  contentId: string
): Promise<IMediaDocument | null> {
  const key = mediaKey(type, contentId);
  const cached = getCachedMedia(type, contentId);
  const complete = recentMedia.get(key) ?? (cached?.partial ? null : cached?.media);
  if (complete) return complete;
  if (unknownMedia.get(key)) return null;
  try {
    const media = await fetchMedia(type as MediaType, contentId);
    if (media) recentMedia.set(key, media);
    else unknownMedia.set(key, true);
    return media;
  } catch (error) {
    if (cached) return cached.media;
    throw error;
  }
}

/**
 * Adds the genres and the Jiten difficulty. Live lookups do not have them, but
 * genre filters and the level of the user need them on logged media.
 */
async function withDetails(media: IMediaDocument): Promise<IMediaDocument> {
  const cached = getCachedMedia(media.type, media.contentId)?.media;
  const jitenDifficulty =
    media.jitenDifficulty ??
    cached?.jitenDifficulty ??
    (await fetchJitenDifficulty(
      media.type,
      media.contentId,
      media.title?.contentTitleNative
    ));
  return {
    ...media,
    genres: media.genres?.length ? media.genres : (cached?.genres ?? []),
    ...(jitenDifficulty !== null && {
      jitenDifficulty,
      jitenSyncedAt: new Date(),
    }),
  };
}

/** Stores media that are not stored yet. Existing documents do not change. */
export async function storeMedia(media: IMediaDocument) {
  // The model of the type also casts the fields that only this type has.
  const model = (MediaBase.discriminators?.[media.type] ??
    MediaBase) as typeof MediaBase;
  try {
    return await model.findOneAndUpdate(
      { contentId: media.contentId, type: media.type },
      { $setOnInsert: media },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );
  } catch (error) {
    // Two requests can store the same media at the same time.
    if ((error as { code?: number }).code !== 11000) throw error;
    return MediaBase.findOne({ contentId: media.contentId });
  }
}

/** The fields that lists and favorites show. */
export function toMediaPreview(media: IMediaDocument) {
  return {
    contentId: media.contentId,
    type: media.type,
    title: media.title,
    contentImage: media.contentImage,
    coverImage: media.coverImage,
    genres: media.genres,
    isAdult: media.isAdult,
    isAdultImage: media.isAdultImage,
  };
}

export interface MediaRef {
  type: string;
  contentId: string;
}

/**
 * Finds media that the user put in a list, a favorite, or a status.
 * Logged media are in the database. The others are in the cache file.
 * Entries that the cache lost are read again from the live sources.
 */
export async function findMedia(refs: MediaRef[]): Promise<IMediaDocument[]> {
  const wanted = new Map(
    refs.map((ref) => [mediaKey(ref.type, ref.contentId), ref])
  );
  if (wanted.size === 0) return [];
  const stored = await MediaBase.find({
    contentId: { $in: [...wanted.values()].map((ref) => ref.contentId) },
  }).lean<IMediaDocument[]>();
  const found = stored.filter((media) =>
    wanted.delete(mediaKey(media.type, media.contentId))
  );
  for (const [key, ref] of wanted) {
    const cached = getCachedMedia(ref.type, ref.contentId);
    if (!cached) continue;
    found.push(cached.media);
    wanted.delete(key);
  }

  const vnIds = [...wanted.values()]
    .filter((ref) => ref.type === 'vn' && /^v\d+$/.test(ref.contentId))
    .map((ref) => ref.contentId);
  if (vnIds.length > 1) {
    const vns = await getVndbVns(vnIds).catch(() => []);
    vns.forEach((media) => recentMedia.set(mediaKey('vn', media.contentId), media));
  }
  for (const ref of wanted.values()) {
    const media = await lookupMedia(ref.type, ref.contentId).catch(() => null);
    if (!media) continue;
    rememberMedia(media);
    found.push(media);
  }
  return found;
}

/**
 * Finds media that the user saves without a log, and keeps them in the cache file.
 * This function does not write to the database.
 */
export async function keepMedia(
  type: string,
  contentId: string
): Promise<IMediaDocument | null> {
  const stored = await MediaBase.findOne({
    contentId,
    type,
  }).lean<IMediaDocument | null>();
  if (stored) return stored;
  const media = await lookupMedia(type, contentId);
  if (media) rememberMedia(media);
  return media;
}

/**
 * Returns stored media. Media that are not stored yet are read from the live source and stored.
 * Call this function only when the user logs media or opens it in the texthooker, whose
 * sessions refer to the stored document. Use `keepMedia` for lists.
 */
export async function ensureMedia(type: string, contentId: string) {
  const stored = await MediaBase.findOne({ contentId, type });
  if (stored) return stored;
  const media = await lookupMedia(type, contentId);
  return media ? storeMedia(await withDetails(media)) : null;
}
