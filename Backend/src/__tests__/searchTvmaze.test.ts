import axios from 'axios';
import { describe, expect, it, vi } from 'vitest';
import { getTvmazeShow, searchTvmaze, tvmazeShowToDocument } from '../services/searchTvmaze.js';

vi.mock('axios', () => ({ default: { get: vi.fn() } }));

const show = {
  id: 7,
  name: 'Hanzawa Naoki',
  language: 'Japanese',
  genres: ['Drama'],
  averageRuntime: 60,
  summary: '<p>A banker &amp; his <b>revenge</b>.</p>',
  _embedded: {
    akas: [{ name: '半沢直樹', country: null }],
    episodes: [{ season: 1 }, { season: 1 }, { season: 2 }],
  },
};

describe('TVmaze', () => {
  it('maps a show to a media document', () => {
    expect(tvmazeShowToDocument(show)).toMatchObject({
      contentId: 'tvmaze-7',
      type: 'tv show',
      title: { contentTitleNative: '半沢直樹', contentTitleRomaji: 'Hanzawa Naoki' },
      episodes: 3,
      seasons: 2,
      episodeDuration: 60,
      description: [{ description: 'A banker & his revenge.' }],
    });
  });

  it('finds only Japanese shows', async () => {
    vi.mocked(axios.get).mockResolvedValue({
      data: [{ show }, { show: { id: 8, name: 'Other', language: 'English' } }],
    });
    expect((await searchTvmaze('hanzawa')).map((item) => item.contentId)).toEqual(['tvmaze-7']);
  });

  it('ignores IDs of other sources', async () => {
    vi.mocked(axios.get).mockClear();
    expect(await getTvmazeShow('abc')).toBeNull();
    expect(axios.get).not.toHaveBeenCalled();
  });
});
