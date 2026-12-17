import { mkdtempSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ensureMedia,
  findMedia,
  keepMedia,
  lookupMedia,
  resetMediaLookupCache,
  searchAllMedia,
} from '../services/mediaLookup.js';
import { addToCatalogue, resetMediaCache } from '../services/mediaCache.js';

const mocks = vi.hoisted(() => ({
  find: vi.fn(),
  findOne: vi.fn(),
  upsert: vi.fn(),
  anilist: vi.fn(),
  vndb: vi.fn(),
  vndbIds: vi.fn(),
  igdb: vi.fn(),
  books: vi.fn(),
  jiten: vi.fn(),
  searchJiten: vi.fn(),
  tvmaze: vi.fn(),
}));

vi.mock('../models/media.model.js', () => ({
  MediaBase: {
    find: mocks.find,
    findOne: mocks.findOne,
    findOneAndUpdate: mocks.upsert,
  },
}));
vi.mock('../services/jiten.js', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../services/jiten.js')>()),
  fetchJitenDifficulty: mocks.jiten,
}));
vi.mock('../services/searchJiten.js', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../services/searchJiten.js')>()),
  searchJiten: mocks.searchJiten,
}));
vi.mock('../services/searchTvmaze.js', () => ({
  searchTvmaze: mocks.tvmaze,
  getTvmazeShow: async () => null,
}));
vi.mock('../models/user.model.js', () => ({ default: {} }));
vi.mock('../services/searchAnilist.js', () => ({ searchAnilist: mocks.anilist }));
vi.mock('../services/searchVndb.js', () => ({
  searchVndb: mocks.vndb,
  getVndbVns: mocks.vndbIds,
}));
vi.mock('../services/searchIgdb.js', () => ({
  searchIgdb: mocks.igdb,
  getIgdbGame: vi.fn(),
}));
vi.mock('../services/searchGoogleBooks.js', () => ({
  searchGoogleBooks: mocks.books,
  getGoogleBook: vi.fn(),
}));

const vn = (contentId: string, title: string) => ({
  contentId,
  type: 'vn',
  title: { contentTitleNative: title },
  isAdult: false,
});

function stored(media: unknown[]) {
  mocks.find.mockReturnValue({ select: () => ({ lean: async () => media }) });
}

/** A query that works with and without `lean`. */
function storedOne(media: unknown) {
  mocks.findOne.mockImplementation(() =>
    Object.assign(Promise.resolve(media), { lean: async () => media })
  );
}

describe('media lookup', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.unstubAllEnvs();
    resetMediaLookupCache();
    resetMediaCache();
    vi.stubEnv('DATA_PATH', mkdtempSync(path.join(os.tmpdir(), 'lookup-')));
    stored([]);
    storedOne(null);
    mocks.jiten.mockResolvedValue(null);
    mocks.searchJiten.mockResolvedValue([]);
    mocks.upsert.mockImplementation(async (_filter, update) => update.$setOnInsert);
  });

  it('finds live results and does not store them', async () => {
    mocks.vndb.mockResolvedValue([vn('v4', 'CLANNAD')]);
    const results = await searchAllMedia(['vn'], 'clannad');
    expect(results.map(({ media }) => media.contentId)).toEqual(['v4']);
    await lookupMedia('vn', 'v4');
    expect(mocks.upsert).not.toHaveBeenCalled();
  });

  it('puts stored media first and removes the live copy', async () => {
    stored([vn('v4', 'CLANNAD')]);
    mocks.vndb.mockResolvedValue([vn('v999', 'CLANNAD'), vn('v4', 'CLANNAD')]);
    const results = await searchAllMedia(['vn'], 'clannad');
    expect(results.map(({ media }) => media.contentId)).toEqual(['v4', 'v999']);
  });

  it('still finds stored media when the live source fails', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    stored([vn('v4', 'CLANNAD')]);
    mocks.vndb.mockRejectedValue(new Error('offline'));
    expect(await searchAllMedia(['vn'], 'clannad')).toHaveLength(1);
  });

  it('does not call IGDB without keys', async () => {
    vi.stubEnv('IGDB_CLIENT_ID', '');
    expect(await searchAllMedia(['game'], 'zelda')).toEqual([]);
    expect(mocks.igdb).not.toHaveBeenCalled();
  });

  it('shows one ID for a TV show that two sources have', async () => {
    const show = (contentId: string, releaseYear: number) => ({
      ...vn(contentId, '半沢直樹'),
      type: 'tv show',
      releaseYear,
    });
    mocks.searchJiten.mockResolvedValue([show('jiten-5', 2013)]);
    mocks.tvmaze.mockResolvedValue([show('tvmaze-7', 2013), show('tvmaze-8', 2020)]);
    const results = await searchAllMedia(['tv show'], '半沢直樹');
    expect(results.map(({ media }) => media.contentId)).toEqual(['jiten-5', 'tvmaze-8']);
  });

  it('keeps the results of one source when the other fails', async () => {
    mocks.searchJiten.mockRejectedValue(new Error('offline'));
    mocks.tvmaze.mockResolvedValue([{ ...vn('tvmaze-7', '半沢直樹'), type: 'tv show' }]);
    expect(await searchAllMedia(['tv show'], '半沢')).toHaveLength(1);
  });

  it('stores media on first use, without a second request after a search', async () => {
    mocks.vndb.mockResolvedValue([vn('v4', 'CLANNAD')]);
    await searchAllMedia(['vn'], 'clannad');
    const media = await ensureMedia('vn', 'v4');
    expect(media?.contentId).toBe('v4');
    expect(mocks.upsert).toHaveBeenCalledOnce();
    expect(mocks.vndbIds).not.toHaveBeenCalled();
  });

  it('stores genres and the difficulty with logged media', async () => {
    mocks.vndbIds.mockResolvedValue([vn('v4', 'CLANNAD')]);
    mocks.jiten.mockResolvedValue(2.5);
    addToCatalogue([
      {
        media: { ...vn('v4', 'CLANNAD'), type: 'vn', genres: ['Drama'] },
        catalogue: 'vndb',
        partial: true,
      },
    ]);
    expect(await ensureMedia('vn', 'v4')).toMatchObject({
      genres: ['Drama'],
      jitenDifficulty: 2.5,
    });
  });

  it('returns stored media without a live request', async () => {
    storedOne(vn('v4', 'CLANNAD'));
    await ensureMedia('vn', 'v4');
    expect(mocks.vndbIds).not.toHaveBeenCalled();
    expect(mocks.upsert).not.toHaveBeenCalled();
  });

  it('maps AniList movies to the movie type', async () => {
    mocks.anilist.mockResolvedValue([
      { ...vn('21519', '君の名は。'), type: 'anime', episodeDuration: 106 },
    ]);
    expect(await lookupMedia('movie', '21519')).toMatchObject({
      type: 'movie',
      runtime: 106,
    });
  });

  it('does not look up IDs of another source', async () => {
    expect(await lookupMedia('vn', 'custom-1')).toBeNull();
    expect(await lookupMedia('anime', 'abc')).toBeNull();
    expect(await lookupMedia('tv show', '1')).toBeNull();
    expect(mocks.anilist).not.toHaveBeenCalled();
  });

  it('keeps the title of a list in the cache and not in the database', async () => {
    mocks.vndbIds.mockResolvedValue([vn('v4', 'CLANNAD')]);
    expect((await keepMedia('vn', 'v4'))?.contentId).toBe('v4');
    expect(mocks.upsert).not.toHaveBeenCalled();

    resetMediaLookupCache();
    mocks.vndbIds.mockClear();
    mocks.find.mockReturnValue({ lean: async () => [] });
    const media = await findMedia([{ type: 'vn', contentId: 'v4' }]);
    expect(media.map((item) => item.contentId)).toEqual(['v4']);
    expect(mocks.vndbIds).not.toHaveBeenCalled();
  });

  it('reads list titles again when the cache is lost', async () => {
    mocks.find.mockReturnValue({ lean: async () => [vn('v1', 'A')] });
    mocks.vndbIds.mockResolvedValue([vn('v2', 'B'), vn('v3', 'C')]);
    const media = await findMedia(['v1', 'v2', 'v3'].map((contentId) => ({ type: 'vn', contentId })));
    expect(media.map((item) => item.contentId)).toEqual(['v1', 'v2', 'v3']);
    expect(mocks.vndbIds).toHaveBeenCalledOnce();
    expect(mocks.upsert).not.toHaveBeenCalled();
  });
});
