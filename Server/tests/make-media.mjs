// Writes the results of the TypeScript server to media.json. Run it only while Backend/ exists:
//   cd Backend && npm run build && cd ../Server && node tests/make-media.mjs
// It sends no requests. The answers of the services are the examples in this file.
import { writeFileSync } from 'node:fs';

const backend = new URL('../../Backend/', import.meta.url);
const { default: axios } = await import(new URL('node_modules/axios/index.js', backend));
const load = (name) => import(new URL(`build/services/${name}.js`, backend));
process.env.IGDB_CLIENT_ID = process.env.IGDB_CLIENT_SECRET = 'key';

const { scoreTitles } = await load('search/titleMatch');
const { anilistMediaToDocument } = await load('searchAnilist');
const { jitenDeckToDocument } = await load('searchJiten');
const { tvmazeShowToDocument } = await load('searchTvmaze');
const { vndbVnToDocument, vndbCharacterView } = await load('searchVndb');

const titles = [
  ['進撃の巨人', 'Shingeki no Kyojin', 'Attack on Titan'], ['スパイダー'], ['CLANNAD'], ['Pokémon'], ['Fate/stay night'],
  ['Crossing Fate', 'Unfated'], ['Fats'], ['ＡＩＲ', 'Air'], ['Steins;Gate', 'シュタインズ・ゲート'], ['か゛くえん'],
  ['Re:ゼロから始める異世界生活', 'Re:Zero kara Hajimeru Isekai Seikatsu'], ['ŌKAMI', 'Ökami'], ['!!!'], [],
  ['ヴァイオレット・エヴァーガーデン', 'Violet Evergarden'], ['２０世紀少年'], ['İstanbul'], ['ＫＡＮＯＮ ～雪の少女～'],
];
const queries = [
  '進撃', '巨人', '撃の巨', '鬼滅', 'すぱいだー', 'ｃｌａｎｎａｄ', 'clannda', 'pokemon', 'fate', 'fate night', 'atack on titan',
  'shingeki no kyojn', 'air', 'steins gate', 'しゅたいんず', 'ゲート', 'がくえん', 're zero', 'isekai zero', 'okami', '  !! ', '',
  'violet evergaden', 'えゔぁー', '20世紀', 'violt', 'kanon', '雪の', 'night stay', 'istanbul', 'titan attack', 'kyojin shingeki',
];
const scores = queries.flatMap((query) => titles.map((list) => [query, list, scoreTitles(query, list)]));

const date = (year, month = null, day = null) => ({ year, month, day });
const anilist = [
  {
    id: 1, title: { romaji: 'Cowboy Bebop', english: 'Cowboy Bebop', native: 'カウボーイビバップ' }, type: 'ANIME', format: 'TV',
    coverImage: { large: 'https://s4.anilist.co/a.jpg' }, episodes: 26, duration: 24, chapters: null, volumes: null,
    synonyms: [' CB ', 'Бибоп'], genres: ['Action'], isAdult: false, bannerImage: null, description: 'Space <i>jazz</i>',
    startDate: date(1998, 4, 3), endDate: date(1999, 4, 24),
  },
  {
    id: 2, title: { romaji: 'X', english: null, native: '漫画' }, type: 'MANGA', format: 'ONE_SHOT', coverImage: { large: null },
    episodes: null, duration: null, chapters: 1, volumes: null, synonyms: ['Y'], genres: [], isAdult: true,
    bannerImage: 'https://s4.anilist.co/b.jpg', description: 'One', startDate: date(2000), endDate: date(2000),
  },
];
for (const [type, format] of [['MANGA', 'MANGA'], ['MANGA', 'NOVEL'], ['ANIME', 'MOVIE']])
  for (const end of [date(2024, 12), date(2023), date(null), date(2024, 2, 29)])
    anilist.push({ ...anilist[0], id: 10 + anilist.length, type, format, startDate: date(2020, 2), endDate: end });

const deck = {
  deckId: 77, mediaType: 4, originalTitle: '吾輩は猫である', romajiTitle: 'Wagahai wa Neko de Aru', englishTitle: '',
  description: 'A cat', coverName: 'https://cdn.jiten.moe/77.jpg', releaseDate: '1905-01-01T00:00:00', characterCount: 1000,
  difficultyRaw: 3.25, childrenDeckCount: 0, genres: [3, 18, 99], aliases: ['猫'],
  links: [{ linkType: 6, url: 'https://www.google.co.jp/books/edition/neko/QotNAQAAIAAJ' }],
};
const jiten = [
  [deck, 'book'],
  [{ ...deck, links: [{ linkType: 6, url: 'https://books.google.com/books?hl=ja&id=abcdefghij_-' }] }, 'book'],
  [{ ...deck, links: [{ linkType: 6, url: 'https://example.com/short' }], releaseDate: '0001-01-01' }, 'book'],
  [{ ...deck, links: null, difficultyRaw: -1, mediaType: 2, childrenDeckCount: 11, medianChildRuntimeSeconds: 2750 }, 'tv show'],
  [{ ...deck, links: [], mediaType: 3, runtimeSeconds: 7290, coverName: 'nocover.jpg', genres: [1, 13, 14] }, 'movie'],
  [{ ...deck, links: [], mediaType: 6, releaseDate: null, description: null, aliases: undefined, genres: undefined }, 'game'],
];

const show = {
  id: 5, name: 'Hanzawa Naoki', language: 'Japanese', genres: ['Drama'], runtime: 60, averageRuntime: 54, premiered: '2013-07-07',
  image: { medium: 'https://static.tvmaze.com/m.jpg', original: 'https://static.tvmaze.com/o.jpg' },
  summary: '<p><b>Banker</b> &amp; &quot;revenge&quot; isn&#39;t &lt;easy&gt;.</p>',
  _embedded: {
    akas: [{ name: '半沢直樹', country: null }, { name: 'Hanzawa', country: { code: 'US' } }, { name: 'Hanzawa Naoki' }],
    episodes: [{ season: 1 }, { season: 1 }, { season: 2 }],
  },
};
const tvmaze = [show, { id: 6, name: '孤独のグルメ', image: null, summary: null, premiered: null, averageRuntime: null, runtime: 30 }];

const shot = (dims, sexual, violence, votecount) => ({
  url: `https://t.vndb.org/sf/${dims}.jpg`, thumbnail: `https://t.vndb.org/st/${dims}.jpg`, dims, sexual, violence, votecount,
});
const vn = {
  id: 'v11', olang: 'ja', aliases: ['F/SN'], released: '2004-01-30', description: 'Grail [spoiler]war[/spoiler]',
  titles: [{ lang: 'en', title: 'Fate', latin: null }, { lang: 'ja', title: 'フェイト', latin: 'Feito' }],
  image: { url: 'https://t.vndb.org/cv/1.jpg', sexual: 1.2 },
  screenshots: [shot([800, 600], 1.5, 0, 3), shot([320, 240], 0, 0, 4), shot([1280, 720], 0, 1.4, 4), shot([1280, 720], 0, 0, 0)],
};
const vndb = [
  [vn, true],
  [{ ...vn, id: 'v12', titles: [vn.titles[0]], screenshots: [shot([600, 800], 0, 0, 1)], released: 'TBA', image: null }, false],
  [{ id: 'v13', screenshots: Array.from({ length: 15 }, (_, index) => shot([640, index], 0.2, 1.5 * (index % 2), 1)) }, false],
];
const character = {
  id: 'c7', name: 'Saber', original: 'セイバー', image: { url: 'https://t.vndb.org/ch/7.jpg', sexual: 0.1, votecount: 3 },
  description: '[b]Knight[/b] [url=/c8]of[/url] [spoiler]Albion[/spoiler] [x]\n\n\n\nEnd [From [url=https://a.b]a[/url]]', age: 15,
  height: 154, birthday: [3, 5], blood_type: 'a',
  vns: [
    { id: 'v11', role: 'side', spoiler: 1 }, { id: 'v11', role: 'main', spoiler: 2 }, { id: 'v12', role: 'appears', spoiler: 0 },
  ],
};
const characters = [
  [character, 'v11'], [character, 'v12'], [character, 'v13'],
  [{ ...character, image: null, description: null, birthday: null, blood_type: null }, 'v11'],
  [{ ...character, image: { url: 'x', sexual: 0 }, description: '[b][/b]' }, 'v11'],
];

const volume = {
  id: 'QotNAQAAIAAJ',
  volumeInfo: {
    title: '坊っちゃん', subtitle: '改版', authors: ['夏目漱石'], publishedDate: '1906', description: '親譲りの', pageCount: 180,
    language: 'ja', imageLinks: { thumbnail: 'http://books.google.com/books/content?id=Q&edge=curl&source=x', smallThumbnail: 'http://b' },
  },
};
const books = [volume, { id: 'b', volumeInfo: { title: 'Botchan', language: 'en', description: 'A teacher' } }, { id: 'c' }];
axios.get = async () => ({ data: { items: books } });
const { searchGoogleBooks } = await load('searchGoogleBooks');
const googleBooks = { items: books, found: await searchGoogleBooks('a') };

const game = { id: 9, name: 'Persona 4', game_type: 0, cover: { image_id: 'co1' }, summary: 'Midnight TV', platforms: [{ name: 'PS2' }] };
const japanese = { name: 'ペルソナ4', comment: 'Japanese title' };
const games = [
  { ...game, alternative_names: [{ name: 'P4' }, japanese], genres: [{ name: 'RPG' }], screenshots: [{ image_id: 'sc1' }] },
  { ...game, id: 10, release_dates: [{ region: 5 }] }, { ...game, id: 11, release_dates: [{ release_region: { region: 'Japan' } }] },
  { ...game, id: 12 }, { ...game, id: 13, game_type: 3, release_dates: [{ region: 5 }] },
  { ...game, id: 14, language_supports: [{ language: { locale: 'ja-JP' } }] },
  { ...game, id: 15, language_supports: [{ language: { locale: 'en-US', name: 'English' } }], alternative_names: [japanese] },
  { ...game, id: 16, game_type: undefined, category: 8, alternative_names: [{ name: 'Perusona', comment: 'romaji, ja' }] },
  { ...game, id: 17, alternative_names: [{ name: 'Ninja', comment: 'Azerbaijan' }] },
];
axios.post = async (url) => ({ data: url.includes('oauth2') ? { access_token: 't', expires_in: 5000 } : games });
const { searchIgdb } = await load('searchIgdb');
const igdb = { items: games, found: await searchIgdb('a') };

const data = {
  scores,
  anilist: anilist.map((media) => [media, anilistMediaToDocument(media)]),
  jiten: jiten.map(([item, type]) => [item, type, jitenDeckToDocument(item, type)]),
  tvmaze: tvmaze.map((item) => [item, tvmazeShowToDocument(item)]),
  vndb: vndb.map(([item, adult]) => [item, adult, vndbVnToDocument(item, adult)]),
  characters: characters.map(([item, id]) => [item, id, vndbCharacterView(item, id)[0] ?? null]),
  googleBooks: [googleBooks],
  igdb: [igdb],
};
const text = Object.entries(data).map(([name, rows]) => `${JSON.stringify(name)}:[\n${rows.map((row) => JSON.stringify(row)).join(',\n')}\n]`);
writeFileSync(new URL('fixtures/media.json', import.meta.url), `{${text.join(',\n')}}\n`);
process.exit(0);
