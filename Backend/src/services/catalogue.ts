import type { IMediaDocument } from '../types.js';
import {
  ANILIST_TASTE_MIN_POPULARITY,
  anilistRating,
  anilistTasteFeatures,
  type AnilistTasteMedia,
} from './anilistTaste.js';
import {
  ANILIST_IDS_QUERY,
  ANILIST_PAGE_SIZE,
  anilistCatalogueQuery,
  anilistRequest,
  type DiscoveredMedia,
} from './anilistTasteSync.js';
import {
  JitenLinkTypeByMediaType,
  fetchJitenDeckIndex,
  lookupJitenDifficulty,
  type IJitenDeckIndex,
} from './jiten.js';
import {
  addToCatalogue,
  catalogueAge,
  finishCatalogueRefresh,
  getCachedMedia,
  listCatalogue,
  mediaKey,
  saveMediaCache,
  type CachedMedia,
  type CatalogueSource,
} from './mediaCache.js';
import { asMovie } from './mediaLookup.js';
import { anilistMediaToDocument } from './searchAnilist.js';
import { getJitenCatalogue } from './searchJiten.js';
import {
  CATALOGUE_BATCH_SIZE,
  getPopularVndbIds,
  getVndbCatalogueEntries,
} from './searchVndb.js';
import { resetTasteRecommendationCache } from './tasteRecommendations.service.js';
import type { VnTasteFeatures } from './vnTaste.js';

/**
 * A catalogue of popular titles for Browse and the recommendations.
 * It is only in the media cache file. The database keeps only logged media.
 */

const DAY_MS = 24 * 60 * 60 * 1000;
const REFRESH_AFTER_MS = 7 * DAY_MS;
const CHECK_EVERY_MS = 60 * 60 * 1000;
// AniList allows 30 requests per minute. Leave half of them for searches.
const ANILIST_SPACING_MS = 4000;
// VNDB allows 200 requests in 5 minutes, and one batch needs at least three.
const VNDB_SPACING_MS = 5000;
const VNDB_LIST_PAGES = 10;
const VNDB_RATE_LIMIT_WAIT_MS = 60_000;
const VNDB_MAX_ATTEMPTS = 5;

type CatalogueType = 'anime' | 'movie' | 'manga' | 'light-novel';

const ANILIST_LISTS: {
  mediaType: CatalogueType;
  type: 'ANIME' | 'MANGA';
  formats: string[];
  pages: number;
}[] = [
  {
    mediaType: 'anime',
    type: 'ANIME',
    formats: ['TV', 'TV_SHORT', 'ONA', 'OVA', 'SPECIAL'],
    pages: 12,
  },
  { mediaType: 'manga', type: 'MANGA', formats: ['MANGA', 'ONE_SHOT'], pages: 10 },
  { mediaType: 'light-novel', type: 'MANGA', formats: ['NOVEL'], pages: 6 },
  { mediaType: 'movie', type: 'ANIME', formats: ['MOVIE'], pages: 4 },
];

const sleep = (ms: number) =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, ms);
  });

export function anilistCatalogueEntry(
  item: DiscoveredMedia,
  mediaType: CatalogueType,
  trending?: number
): CachedMedia {
  const document = { ...anilistMediaToDocument(item), genres: item.genres ?? [] };
  return {
    media:
      mediaType === 'movie'
        ? asMovie(document)
        : ({ ...document, type: mediaType } as IMediaDocument),
    catalogue: 'anilist',
    features: anilistTasteFeatures(item),
    votes: item.popularity,
    rating: anilistRating(item.averageScore),
    ...(trending !== undefined && { trending }),
  };
}

async function refreshAnilist(): Promise<Set<string>> {
  const keys = new Set<string>();
  const add = (added: CachedMedia[]) => {
    addToCatalogue(added);
    added.forEach(({ media }) => keys.add(mediaKey(media.type, media.contentId)));
  };
  for (const list of ANILIST_LISTS) {
    const trending = new Map<number, number>();
    const request = async (sort: string, page: number) =>
      (
        await anilistRequest<{
          Page: { pageInfo: { hasNextPage: boolean }; media: DiscoveredMedia[] };
        }>(
          anilistCatalogueQuery(sort),
          { page, type: list.type, formats: list.formats },
          ANILIST_SPACING_MS
        )
      ).Page;

    const trendingPage = await request('TRENDING_DESC', 1);
    trendingPage.media.forEach((item, index) => trending.set(item.id, index));
    const toEntries = (media: DiscoveredMedia[]) =>
      media
        .filter((item) => item.title?.native)
        .map((item) =>
          anilistCatalogueEntry(item, list.mediaType, trending.get(item.id))
        );
    add(toEntries(trendingPage.media));
    for (let page = 1; page <= list.pages; page += 1) {
      const result = await request('POPULARITY_DESC', page);
      add(toEntries(result.media));
      if (!result.pageInfo.hasNextPage) break;
    }
  }
  return keys;
}

/** VNDB also limits the execution time per minute, so wait when it asks for it. */
async function withVndbRetry<T>(request: () => Promise<T>): Promise<T> {
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await request();
    } catch (error) {
      const isRateLimit = (error as { statusCode?: number }).statusCode === 429;
      if (!isRateLimit || attempt >= VNDB_MAX_ATTEMPTS) throw error;
      await sleep(VNDB_RATE_LIMIT_WAIT_MS);
    }
  }
}

async function refreshVndb(): Promise<Set<string>> {
  const keys = new Set<string>();
  for (let page = 1; page <= VNDB_LIST_PAGES; page += 1) {
    const { ids, more } = await withVndbRetry(() => getPopularVndbIds(page));
    for (let i = 0; i < ids.length; i += CATALOGUE_BATCH_SIZE) {
      const batch = ids.slice(i, i + CATALOGUE_BATCH_SIZE);
      const entries = await withVndbRetry(() => getVndbCatalogueEntries(batch));
      addToCatalogue(entries);
      entries.forEach(({ media }) =>
        keys.add(mediaKey(media.type, media.contentId))
      );
      await sleep(VNDB_SPACING_MS);
    }
    if (!more) break;
  }
  return keys;
}

/** Copies the Jiten difficulty to each AniList and VNDB title, and the trending rank to VNs. */
export function applyJitenIndex(index: IJitenDeckIndex) {
  const entries = listCatalogue(['anime', 'movie', 'manga', 'light-novel', 'vn']);
  for (const entry of entries) {
    if (entry.catalogue === 'jiten') continue;
    const { media } = entry;
    media.jitenDifficulty = lookupJitenDifficulty(
      index,
      media.type,
      media.contentId
    );
    // AniList has its own trending list. VNDB has none.
    if (media.type === 'vn') {
      entry.trending = index.trending.get(
        `${JitenLinkTypeByMediaType.vn}:${media.contentId}`
      );
    }
  }
}

async function refreshJiten(): Promise<Set<string>> {
  const index = await fetchJitenDeckIndex();
  if (!index) throw new Error('JITEN_API_URL is not set');
  applyJitenIndex(index);
  const entries = await getJitenCatalogue();
  addToCatalogue(entries);
  return new Set(
    entries.map(({ media }) => mediaKey(media.type, media.contentId))
  );
}

const REFRESH: Record<CatalogueSource, () => Promise<Set<string>>> = {
  anilist: refreshAnilist,
  vndb: refreshVndb,
  jiten: refreshJiten,
};

let refreshing = false;

/** Refreshes the sources that are older than a week. A source that fails waits for the next check. */
export async function refreshCatalogue(): Promise<void> {
  if (refreshing) return;
  refreshing = true;
  try {
    let changed = false;
    for (const source of ['anilist', 'vndb', 'jiten'] as const) {
      // New titles need a difficulty, so Jiten also runs after the other sources.
      const isDue =
        catalogueAge(source) >= REFRESH_AFTER_MS || (source === 'jiten' && changed);
      if (!isDue) continue;
      try {
        console.log(`📚 Refreshing the ${source} media cache`);
        finishCatalogueRefresh(source, await REFRESH[source]());
        changed = true;
      } catch (error) {
        console.warn(
          `📚 The ${source} media cache refresh failed:`,
          error instanceof Error ? error.message : error
        );
      }
      await saveMediaCache();
      resetTasteRecommendationCache();
    }
    if (changed) console.log('📚 The media cache is up to date');
  } finally {
    refreshing = false;
  }
}

export function initCatalogue(): void {
  if (process.env.MEDIA_CACHE_ENABLED?.trim().toLowerCase() === 'false') return;
  void refreshCatalogue();
  setInterval(() => void refreshCatalogue(), CHECK_EVERY_MS).unref();
}

export interface CatalogueFeatures extends VnTasteFeatures {
  mediaId: string;
  votes: number | null;
  rating: number | null;
}

function toFeatures(entry: CachedMedia): CatalogueFeatures[] {
  return entry.features
    ? [
        {
          mediaId: entry.media.contentId,
          ...entry.features,
          votes: entry.votes ?? null,
          rating: entry.rating ?? null,
        },
      ]
    : [];
}

export function listCatalogueFeatures(
  type: string,
  minVotes: number
): CatalogueFeatures[] {
  return listCatalogue([type])
    .filter((entry) => (entry.votes ?? 0) >= minVotes)
    .flatMap(toFeatures);
}

// Features of logged titles outside the catalogue. They are only in memory.
const historyFeatures = new Map<string, CatalogueFeatures>();

/** Taste features of the given titles, from the cache or else from the live source. */
export async function getTitleFeatures(
  family: 'vn' | 'anilist',
  ids: string[]
): Promise<CatalogueFeatures[]> {
  const types = family === 'vn' ? ['vn'] : ['anime', 'manga', 'light-novel'];
  const found = new Map<string, CatalogueFeatures>();
  for (const id of ids) {
    const features =
      types
        .map((type) => getCachedMedia(type, id))
        .flatMap((entry) => (entry ? toFeatures(entry) : []))[0] ??
      historyFeatures.get(id);
    if (features) found.set(id, features);
  }
  const missing = ids.filter(
    (id) => !found.has(id) && (family === 'vn' ? /^v\d+$/ : /^\d+$/).test(id)
  );
  try {
    for (let i = 0; i < missing.length; i += ANILIST_PAGE_SIZE) {
      const batch = missing.slice(i, i + ANILIST_PAGE_SIZE);
      const live =
        family === 'vn'
          ? (await getVndbCatalogueEntries(batch)).flatMap(toFeatures)
          : (
              await anilistRequest<{ Page: { media: AnilistTasteMedia[] } }>(
                ANILIST_IDS_QUERY,
                { ids: batch.map(Number) }
              )
            ).Page.media.map((item) => ({
              mediaId: String(item.id),
              ...anilistTasteFeatures(item),
              votes: item.popularity,
              rating: anilistRating(item.averageScore),
            }));
      for (const features of live) {
        found.set(features.mediaId, features);
        historyFeatures.set(features.mediaId, features);
      }
    }
  } catch (error) {
    console.warn(
      'Could not read the taste of logged titles:',
      error instanceof Error ? error.message : error
    );
  }
  return [...found.values()];
}

export { ANILIST_TASTE_MIN_POPULARITY };
