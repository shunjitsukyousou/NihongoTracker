import axios from 'axios';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  TwinFinder,
  getJitenCatalogue,
  getJitenMedia,
  jitenDeckToDocument,
  searchJiten,
  type JitenDeckItem,
} from '../services/searchJiten.js';

vi.mock('axios', () => ({ default: { get: vi.fn() } }));

const drama: JitenDeckItem = {
  deckId: 12,
  mediaType: 2,
  originalTitle: '半沢直樹',
  romajiTitle: 'Hanzawa Naoki',
  englishTitle: '',
  coverName: 'https://cdn.jiten.moe/12/cover.jpg',
  releaseDate: '2013-07-07T00:00:00',
  difficultyRaw: 3.2,
  externalRating: 81,
  childrenDeckCount: 10,
  medianChildRuntimeSeconds: 2880,
  genres: [4, 17],
  isTrending: true,
  links: [],
};

const page = (data: JitenDeckItem[], totalItems = data.length) => ({
  status: 200,
  data: { data, totalItems },
});

beforeEach(() => {
  vi.stubEnv('JITEN_API_URL', 'https://jiten.example/api');
  vi.mocked(axios.get).mockReset();
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

describe('Jiten titles', () => {
  it('maps a TV show', () => {
    expect(jitenDeckToDocument(drama, 'tv show')).toMatchObject({
      contentId: 'jiten-12',
      type: 'tv show',
      title: { contentTitleNative: '半沢直樹', contentTitleEnglish: undefined },
      genres: ['Drama', 'Thriller'],
      releaseYear: 2013,
      episodes: 10,
      episodeDuration: 48,
      jitenDifficulty: 3.2,
      jitenDeckId: 12,
      isAdult: false,
    });
  });

  it('uses the Google Books ID of a book and marks unknown values', () => {
    const book = jitenDeckToDocument(
      {
        ...drama,
        mediaType: 4,
        coverName: 'nocover.jpg',
        releaseDate: '0001-01-01T00:00:00',
        difficultyRaw: -1,
        genres: [18],
        links: [{ linkId: 1, deckId: 12, linkType: 6, url: 'https://books.google.com/books?id=QotNAQAAIAAJ' }],
      },
      'book'
    );
    expect(book).toMatchObject({
      contentId: 'gbooks-QotNAQAAIAAJ',
      contentImage: undefined,
      releaseYear: null,
      jitenDifficulty: null,
      isAdult: true,
    });
  });

  it('leaves light novels to AniList', async () => {
    const lightNovel = {
      ...drama,
      mediaType: 4,
      links: [{ linkId: 1, deckId: 12, linkType: 4, url: 'https://anilist.co/manga/1' }],
    };
    vi.mocked(axios.get).mockResolvedValue(page([lightNovel]));
    expect(await searchJiten('book', '半沢')).toEqual([]);
  });

  it('reads one title only when its type matches', async () => {
    vi.mocked(axios.get).mockResolvedValue({ status: 200, data: { data: { mainDeck: drama } } });
    expect((await getJitenMedia('tv show', 'jiten-12'))?.contentId).toBe('jiten-12');
    expect(await getJitenMedia('game', 'jiten-12')).toBeNull();
    expect(await getJitenMedia('tv show', 'tvmaze-1')).toBeNull();
  });

  it('builds the catalogue in popularity order', async () => {
    vi.useFakeTimers();
    vi.mocked(axios.get).mockImplementation(async (_url, config) =>
      (config?.params as { mediaType: number }).mediaType === 2
        ? page([drama, { ...drama, deckId: 13, isTrending: false }])
        : page([])
    );
    const request = getJitenCatalogue();
    await vi.runAllTimersAsync();
    const entries = await request;
    expect(entries.map(({ media }) => media.contentId)).toEqual(['jiten-12', 'jiten-13']);
    expect(entries[0].votes).toBeGreaterThan(entries[1].votes ?? 0);
    expect(entries[0]).toMatchObject({ catalogue: 'jiten', rating: 81, trending: 0 });
    expect(entries[1].trending).toBeUndefined();
  });

  it('finds twins by title, type, and year', () => {
    const twins = new TwinFinder();
    const show = { ...jitenDeckToDocument(drama, 'tv show'), contentId: 'tvmaze-7' };
    twins.add(show);
    const title = jitenDeckToDocument(drama, 'tv show');
    expect(twins.hasTwin(title)).toBe(true);
    expect(twins.hasTwin({ ...title, releaseYear: 2020 })).toBe(false);
    expect(twins.hasTwin({ ...title, type: 'movie' })).toBe(false);
    // Two editions of one book have different Google Books IDs, so they are not twins.
    expect(twins.hasTwin({ ...show, contentId: 'tvmaze-8' })).toBe(false);
  });
});
