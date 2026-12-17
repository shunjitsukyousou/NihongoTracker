import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  getVndbCatalogueEntries,
  getVndbCharacters,
  getVndbVns,
  searchVndb,
  vndbVnToDocument,
  vndbCast,
} from '../services/searchVndb.js';

const clannad = {
  id: 'v4',
  olang: 'ja',
  titles: [
    { lang: 'en', title: 'Clannad' },
    { lang: 'ja', title: 'クラナド', latin: 'Kuranado' },
  ],
  aliases: ['CLANNAD'],
  released: '2004-04',
  description: 'A story.',
  image: { url: 'https://t.vndb.org/cv/1.jpg', sexual: 0.1 },
  screenshots: [
    { url: 'a', thumbnail: 'at', dims: [800, 600] as [number, number], sexual: 0, violence: 0, votecount: 0 },
    { url: 'b', thumbnail: 'bt', dims: [800, 600] as [number, number], sexual: 0, violence: 0, votecount: 3 },
  ],
};

describe('VNDB live lookup', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('maps a VN to a media document', () => {
    expect(vndbVnToDocument(clannad, true)).toMatchObject({
      contentId: 'v4',
      type: 'vn',
      title: {
        contentTitleNative: 'クラナド',
        contentTitleRomaji: 'Kuranado',
        contentTitleEnglish: 'Clannad',
      },
      releaseYear: 2004,
      isAdult: true,
      isAdultImage: false,
      // An image without votes counts as adult, so it is not the banner.
      coverImage: 'b',
    });
    expect(vndbVnToDocument({ id: 'v1', released: 'TBA' }, false).releaseYear).toBeNull();
  });

  it('marks adult VNs with a second request', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(Response.json({ results: [clannad, { ...clannad, id: 'v5' }] }))
      .mockResolvedValueOnce(Response.json({ results: [{ id: 'v5' }] }));
    vi.stubGlobal('fetch', fetchMock);
    const results = await searchVndb('clannad');
    expect(results.map((item) => [item.contentId, item.isAdult])).toEqual([
      ['v4', false],
      ['v5', true],
    ]);
  });

  it('reads many VNs in batches', async () => {
    const fetchMock = vi.fn(async (_url: string, init: RequestInit) => {
      const body = JSON.parse(String(init.body));
      return Response.json({ results: body.fields ? [clannad] : [] });
    });
    vi.stubGlobal('fetch', fetchMock);
    await getVndbVns(Array.from({ length: 60 }, (_, index) => `v${index + 1}`));
    expect(fetchMock).toHaveBeenCalledTimes(4);
    expect(await getVndbVns([])).toEqual([]);
  });

  it('reads the characters of one VN, with the most important role', async () => {
    const fetchMock = vi.fn(async () =>
      Response.json({
        results: [
          {
            id: 'c1',
            name: 'Nagisa',
            original: '渚',
            birthday: [12, 24],
            blood_type: 'a',
            image: { url: 'x', sexual: 0, votecount: 2 },
            vns: [
              { id: 'v4', role: 'side', spoiler: 1 },
              { id: 'v4', role: 'main', spoiler: 0 },
              { id: 'v9', role: 'appears', spoiler: 0 },
            ],
          },
        ],
      })
    );
    vi.stubGlobal('fetch', fetchMock);
    expect(await getVndbCharacters('v4')).toEqual([
      expect.objectContaining({
        characterId: 'c1',
        role: 'main',
        spoiler: 0,
        birthMonth: 12,
        birthDay: 24,
        bloodType: 'A',
        isAdultImage: false,
      }),
    ]);
    await getVndbCharacters('v4');
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it('builds catalogue entries with taste features and without spoiler tags', async () => {
    const tag = { category: 'cont', rating: 2.4, spoiler: 0, lie: false };
    const vn = {
      ...clannad,
      votecount: 5000,
      rating: 84,
      tags: [
        { ...tag, id: 'g1', name: 'Drama' },
        { ...tag, id: 'g2', name: 'Secret', spoiler: 2 },
        { ...tag, id: 'g3', name: 'Weak', rating: 0.5 },
      ],
      developers: [{ id: 'p24', name: 'Key' }],
      staff: [
        { id: 's1', name: 'Maeda Jun', role: 'scenario' },
        { id: 's2', name: 'Artist', role: 'art' },
      ],
    };
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValueOnce(Response.json({ results: [vn] }))
        .mockResolvedValueOnce(Response.json({ results: [] }))
        .mockResolvedValueOnce(
          Response.json({
            results: [{ id: 'v4', va: [{ staff: { id: 's9', name: 'Actor' }, character: {} }] }],
          })
        )
    );
    const entries = await getVndbCatalogueEntries(['v4']);
    expect(entries[0]).toMatchObject({ votes: 5000, partial: true, media: { genres: ['Drama'] } });
    expect(entries[0].features).toMatchObject({
      tags: [{ id: 'g1', w: 0.8 }],
      writers: [{ name: 'Maeda Jun' }],
      developers: [{ name: 'Key' }],
      seiyuu: [{ id: 's9', name: 'Actor' }],
    });
  });

  it('puts the voice actors of main characters first and ignores other VNs', () => {
    const va = (id: string, role: string, vnId = 'v4') => ({
      staff: { id, name: id },
      character: { vns: [{ id: vnId, role }] },
    });
    const cast = vndbCast({
      id: 'v4',
      va: [va('s1', 'side'), va('s2', 'main', 'v9'), va('s3', 'main'), va('s1', 'primary')],
    });
    expect(cast.map((actor) => actor.id)).toEqual(['s3', 's1', 's2']);
  });

  it('splits a request that VNDB finds too large', async () => {
    const sizes: number[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: string, init: RequestInit) => {
        const body = JSON.parse(String(init.body));
        if (!body.fields?.includes('tags.id')) return Response.json({ results: [] });
        sizes.push(body.results);
        return body.results > 2
          ? new Response('Too much data selected', { status: 400 })
          : Response.json({ results: [clannad] });
      })
    );
    expect(await getVndbCatalogueEntries(['v1', 'v2', 'v3', 'v4'])).toHaveLength(2);
    expect(sizes).toEqual([4, 2, 2]);
  });
});
