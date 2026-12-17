import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  addToCatalogue,
  catalogueAge,
  finishCatalogueRefresh,
  getCachedMedia,
  getPopularity,
  listCatalogue,
  rememberMedia,
  resetMediaCache,
  saveMediaCache,
  type CachedMedia,
} from '../services/mediaCache.js';

const entry = (contentId: string, votes: number, patch: Partial<CachedMedia> = {}): CachedMedia => ({
  media: { contentId, type: 'vn', title: { contentTitleNative: contentId }, isAdult: false },
  catalogue: 'vndb',
  votes,
  ...patch,
});

let folder: string;

beforeEach(() => {
  folder = mkdtempSync(path.join(os.tmpdir(), 'media-cache-'));
  vi.stubEnv('DATA_PATH', folder);
  resetMediaCache();
});
afterEach(async () => {
  await saveMediaCache();
  vi.unstubAllEnvs();
  resetMediaCache();
  rmSync(folder, { recursive: true, force: true });
});

describe('media cache', () => {
  it('keeps its entries after a restart', async () => {
    addToCatalogue([entry('v1', 10)]);
    finishCatalogueRefresh('vndb', new Set(['vn:v1']));
    await saveMediaCache();
    resetMediaCache();
    expect(getCachedMedia('vn', 'v1')?.votes).toBe(10);
    expect(catalogueAge('vndb')).toBeLessThan(60_000);
    expect(catalogueAge('anilist')).toBeGreaterThan(1e12);
  });

  it('starts empty when the file is damaged', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    rememberMedia(entry('v1', 1).media);
    await saveMediaCache();
    const file = path.join(folder, 'cache', 'media.json.gz');
    expect(existsSync(file)).toBe(true);
    writeFileSync(file, 'damaged');
    resetMediaCache();
    expect(getCachedMedia('vn', 'v1')).toBeUndefined();
  });

  it('removes old catalogue titles but keeps saved titles', () => {
    addToCatalogue([entry('v1', 3), entry('v2', 2), entry('v3', 1)]);
    rememberMedia(entry('v2', 2).media);
    finishCatalogueRefresh('vndb', new Set(['vn:v3']));
    expect(getCachedMedia('vn', 'v1')).toBeUndefined();
    expect(getCachedMedia('vn', 'v2')).toMatchObject({ saved: true });
    expect(listCatalogue(['vn']).map(({ media }) => media.contentId)).toEqual(['v3']);
  });

  it('does not replace full details or the difficulty with a partial entry', () => {
    rememberMedia({ ...entry('v1', 1).media, coverImage: 'full', jitenDifficulty: 2 });
    addToCatalogue([entry('v1', 5, { partial: true })]);
    expect(getCachedMedia('vn', 'v1')).toMatchObject({
      votes: 5,
      saved: true,
      partial: false,
      media: { coverImage: 'full', jitenDifficulty: 2 },
    });
  });

  it('ranks popularity inside one type', () => {
    const anime = entry('1', 900_000);
    anime.media = { ...anime.media, type: 'anime' };
    addToCatalogue([entry('v1', 10), entry('v2', 5), anime]);
    expect(getPopularity('vn', 'v1')).toBe(1);
    expect(getPopularity('vn', 'v2')).toBe(0.5);
    expect(getPopularity('anime', '1')).toBe(1);
    expect(getPopularity('vn', 'v9')).toBe(0);
  });

  it('does not compare the votes of two sources', () => {
    const movie = (contentId: string, votes: number, catalogue: 'anilist' | 'jiten') => {
      const item = entry(contentId, votes, { catalogue });
      return { ...item, media: { ...item.media, type: 'movie' as const } };
    };
    addToCatalogue([movie('1', 400_000, 'anilist'), movie('jiten-1', 1_000_000, 'jiten')]);
    expect(getPopularity('movie', '1')).toBe(1);
    expect(getPopularity('movie', 'jiten-1')).toBe(1);
  });
});
