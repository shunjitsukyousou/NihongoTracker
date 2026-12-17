import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Types } from 'mongoose';
import { browseMedia, getBrowseGenres, type BrowseFilters } from '../services/browse.service.js';
import { getLevelRecommendations, resetLevelRecommendationCache } from '../services/levelRecommendations.service.js';
import {
  getTasteRecommendations,
  resetTasteRecommendationCache,
} from '../services/tasteRecommendations.service.js';
import { addToCatalogue, resetMediaCache, type CachedMedia } from '../services/mediaCache.js';

// The database has no media. All titles come from the cache.
const mocks = vi.hoisted(() => ({ logs: vi.fn(), fetch: vi.fn() }));
const emptyQuery = vi.hoisted(() => () => {
  const query: Record<string, unknown> = {};
  for (const name of ['select', 'sort', 'limit']) query[name] = () => query;
  query.lean = async () => [];
  return query;
});
vi.mock('../models/media.model.js', () => ({
  MediaBase: { find: emptyQuery, aggregate: async () => [] },
  Anime: {},
  Manga: {},
  Reading: {},
}));
vi.mock('../models/log.model.js', () => ({
  default: {
    aggregate: () => Object.assign(Promise.resolve(mocks.logs()), { allowDiskUse: async () => [] }),
    distinct: async () => ['v1'],
  },
}));
vi.mock('../models/mediaReview.model.js', () => ({ default: { aggregate: async () => [] } }));
vi.mock('../models/vnTaste.model.js', () => ({ default: { find: emptyQuery } }));
vi.mock('../models/anilistTaste.model.js', () => ({ default: { find: emptyQuery } }));
vi.mock('../models/userMediaStatus.model.js', () => ({ default: { find: emptyQuery } }));
vi.mock('../models/levelRecommendationDismissal.model.js', () => ({ default: { find: emptyQuery } }));
vi.mock('../services/xp.js', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../services/xp.js')>()),
  getUserConsumedDifficulty: async () => 50,
  effectiveComfort: () => 50,
}));

const writer = { id: 's1', name: 'Writer', w: 1 };
function vn(contentId: string, votes: number, patch: Partial<CachedMedia['media']> = {}, writers = [writer]): CachedMedia {
  return {
    media: {
      contentId,
      type: 'vn',
      title: { contentTitleNative: contentId },
      isAdult: false,
      genres: ['Drama'],
      jitenDifficulty: 2.5,
      releaseYear: 2004,
      ...patch,
    },
    catalogue: 'vndb',
    votes,
    rating: 80,
    features: { tags: [], writers, directors: [], seiyuu: [], developers: [] },
  };
}

const filters: BrowseFilters = { types: ['vn'], genres: [], sort: 'popular', page: 1, limit: 2 };
const user = { _id: new Types.ObjectId(), settings: { hideAdultFromSearch: true } };
const ids = (result: { items: { contentId: string }[] }) => result.items.map((item) => item.contentId);

beforeEach(() => {
  resetMediaCache();
  resetLevelRecommendationCache();
  resetTasteRecommendationCache();
  vi.stubGlobal('fetch', mocks.fetch);
  mocks.logs.mockReturnValue([{ _id: 'v1', minutes: 600 }]);
  addToCatalogue([
    vn('v1', 900),
    vn('v2', 500, { jitenDifficulty: 5, genres: ['Horror'] }, []),
    vn('v3', 800, { isAdult: true }),
    vn('v4', 400, { releaseYear: 2015, jitenDifficulty: 2.6 }),
  ]);
});

describe('views on the catalogue', () => {
  it('browses popular titles in pages and hides adult titles', async () => {
    const first = await browseMedia(filters, user);
    expect(ids(first)).toEqual(['v1', 'v2']);
    expect(first.hasMore).toBe(true);
    expect(first.items[0]).toMatchObject({ rating: 4, reviewCount: 0, year: 2004 });
    const second = await browseMedia({ ...filters, page: 2 }, user);
    expect(ids(second)).toEqual(['v4']);
    expect(second.hasMore).toBe(false);
  });

  it('filters and sorts Browse', async () => {
    expect(ids(await browseMedia({ ...filters, year: 2015 }, user))).toEqual(['v4']);
    expect(ids(await browseMedia({ ...filters, genres: ['Horror'] }, user))).toEqual(['v2']);
    expect(ids(await browseMedia({ ...filters, maxJiten: 3 }, user))).toEqual(['v1', 'v4']);
    expect(ids(await browseMedia({ ...filters, sort: 'hardest' }, user))).toEqual(['v2', 'v4']);
    expect(ids(await browseMedia({ ...filters, sort: 'trending' }, user))).toEqual([]);
    expect(await getBrowseGenres(['vn'])).toEqual(['Drama', 'Horror']);
  });

  it('recommends catalogue titles at the level of the user', async () => {
    const result = await getLevelRecommendations(user, {
      category: 'reading',
      limit: 10,
      filters: { includeGenres: true },
    });
    expect(ids(result)).toContain('v4');
    expect(ids(result)).not.toContain('v1');
    expect(ids(result)).not.toContain('v2');
    expect(ids(result)).not.toContain('v3');
    expect(result.availableGenres).toEqual(['Drama']);
  });

  it('shows books, TV shows, and games', async () => {
    const title = (contentId: string, type: 'book' | 'game' | 'tv show'): CachedMedia => ({
      ...vn(contentId, 10, { type, title: { contentTitleNative: `題 ${contentId}` } }),
      catalogue: 'jiten',
      features: undefined,
      trending: 1,
    });
    addToCatalogue([title('jiten-1', 'book'), title('jiten-2', 'tv show'), title('jiten-3', 'game')]);
    const types: BrowseFilters['types'] = ['book', 'tv show', 'game'];
    expect(ids(await browseMedia({ ...filters, types, limit: 10 }, user))).toHaveLength(3);
    expect(ids(await browseMedia({ ...filters, types, limit: 10, sort: 'trending' }, user))).toHaveLength(3);
    const level = await getLevelRecommendations(user, { category: 'listening', limit: 10 });
    expect(ids(level)).toEqual(['jiten-2']);
  });

  it('recommends catalogue titles for the taste of the user without a live request', async () => {
    const result = await getTasteRecommendations(user, 10);
    expect(ids(result)).toEqual(['v4']);
    expect(result.items[0].reasons).toEqual([{ kind: 'writer', name: 'Writer' }]);
    expect(mocks.fetch).not.toHaveBeenCalled();
  });
});
