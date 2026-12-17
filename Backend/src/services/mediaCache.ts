import { existsSync, readFileSync } from 'node:fs';
import { mkdir, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';
import { gunzipSync, gzip } from 'node:zlib';
import { getDataPath } from '../dataPath.js';
import type { IMediaDocument } from '../types.js';
import type { VnTasteFeatures } from './vnTaste.js';

/**
 * Media that the user did not log. They are in one file outside the database.
 * The file is only a cache: the app reads lost entries again from the live sources.
 */

const CACHE_VERSION = 2;
const compress = promisify(gzip);

export type CatalogueSource = 'anilist' | 'vndb' | 'jiten';

export interface CachedMedia {
  media: IMediaDocument;
  /** Set for titles of the catalogue. Votes sort titles of one type by popularity. */
  catalogue?: CatalogueSource;
  votes?: number | null;
  /** Average of the source, from 0 to 100. */
  rating?: number | null;
  /** Position in the trending list of the source. 0 is the first. */
  trending?: number;
  features?: VnTasteFeatures;
  /** The user put this title in a list, so a catalogue refresh keeps it. */
  saved?: boolean;
  /** Some details are missing, such as screenshots. */
  partial?: boolean;
}

interface CacheFile {
  version: number;
  refreshedAt: Partial<Record<CatalogueSource, number>>;
  entries: CachedMedia[];
}

let entries: Map<string, CachedMedia> | null = null;
let refreshedAt: CacheFile['refreshedAt'] = {};
let popularity: Map<string, number> | null = null;
let writing: Promise<void> = Promise.resolve();

export const mediaKey = (type: string, contentId: string) =>
  `${type}:${contentId}`;

function cacheFile() {
  return path.join(getDataPath(), 'cache', 'media.json.gz');
}

function load(): Map<string, CachedMedia> {
  if (entries) return entries;
  entries = new Map();
  const file = cacheFile();
  if (existsSync(file)) {
    try {
      const data = JSON.parse(
        gunzipSync(readFileSync(file)).toString('utf8')
      ) as CacheFile;
      if (data.version === CACHE_VERSION) {
        refreshedAt = data.refreshedAt;
        for (const entry of data.entries) {
          entries.set(mediaKey(entry.media.type, entry.media.contentId), entry);
        }
      }
    } catch (error) {
      console.warn('The media cache is damaged, so it starts empty:', error);
    }
  }
  return entries;
}

/** Writes the cache file. Writes run one after the other. */
export function saveMediaCache(): Promise<void> {
  writing = writing
    .then(async () => {
      const file = cacheFile();
      const data: CacheFile = {
        version: CACHE_VERSION,
        refreshedAt,
        entries: [...load().values()],
      };
      await mkdir(path.dirname(file), { recursive: true });
      await writeFile(`${file}.tmp`, await compress(JSON.stringify(data)));
      await rename(`${file}.tmp`, file);
    })
    .catch((error) => console.warn('Could not write the media cache:', error));
  return writing;
}

export function resetMediaCache() {
  entries = null;
  popularity = null;
  refreshedAt = {};
}

export function getCachedMedia(
  type: string,
  contentId: string
): CachedMedia | undefined {
  return load().get(mediaKey(type, contentId));
}

/** Popular titles of the live sources. */
export function listCatalogue(types: readonly string[]): CachedMedia[] {
  return [...load().values()].filter(
    (entry) => entry.catalogue && types.includes(entry.media.type)
  );
}

/** Adds catalogue entries. Saved entries stay saved and keep their full details. */
export function addToCatalogue(added: CachedMedia[]) {
  const all = load();
  for (const entry of added) {
    const key = mediaKey(entry.media.type, entry.media.contentId);
    const current = all.get(key);
    const keepsDetails = entry.partial && current && !current.partial;
    // Keep the old difficulty until the Jiten refresh runs.
    entry.media.jitenDifficulty ??= current?.media.jitenDifficulty;
    all.set(key, {
      ...entry,
      ...(current?.saved && { saved: true }),
      ...(keepsDetails && {
        media: {
          ...current.media,
          genres: entry.media.genres,
          jitenDifficulty: entry.media.jitenDifficulty,
        },
        partial: false,
      }),
    });
  }
  popularity = null;
}

/** Ends a refresh: removes titles of the source that the refresh did not add. */
export function finishCatalogueRefresh(
  source: CatalogueSource,
  currentKeys: Set<string>
) {
  const all = load();
  for (const [key, entry] of all) {
    if (entry.catalogue !== source || currentKeys.has(key)) continue;
    if (entry.saved) {
      all.set(key, { media: entry.media, saved: true, partial: entry.partial });
    } else {
      all.delete(key);
    }
  }
  refreshedAt[source] = Date.now();
  popularity = null;
}

export function catalogueAge(source: CatalogueSource): number {
  load();
  return Date.now() - (refreshedAt[source] ?? 0);
}

/** Keeps a title that the user saved but did not log. */
export function rememberMedia(media: IMediaDocument) {
  const key = mediaKey(media.type, media.contentId);
  const current = load().get(key);
  load().set(key, { ...current, media, saved: true, partial: false });
  void saveMediaCache();
}

/**
 * Popularity from 0 to 1 inside one media type and source, because the sources
 * count different things. Titles outside the catalogue have 0.
 */
export function getPopularity(type: string, contentId: string): number {
  popularity ??= rankByVotes();
  return popularity.get(mediaKey(type, contentId)) ?? 0;
}

function rankByVotes(): Map<string, number> {
  const groups = new Map<string, CachedMedia[]>();
  for (const entry of load().values()) {
    if (!entry.catalogue) continue;
    const group = `${entry.catalogue}:${entry.media.type}`;
    const list = groups.get(group) ?? [];
    list.push(entry);
    groups.set(group, list);
  }
  const ranks = new Map<string, number>();
  for (const list of groups.values()) {
    list.sort((a, b) => (b.votes ?? 0) - (a.votes ?? 0));
    list.forEach(({ media }, index) =>
      ranks.set(mediaKey(media.type, media.contentId), 1 - index / list.length)
    );
  }
  return ranks;
}
