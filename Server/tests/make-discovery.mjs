// Writes the results of the TypeScript server to discovery.json. Run it only while Backend/ exists:
//   cd Backend && npm run build && cd ../Server && node tests/make-discovery.mjs
// It needs no database and sends no requests. The models give the examples in this file.
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

process.env.DATA_PATH = mkdtempSync(path.join(tmpdir(), 'discovery-'));
const load = (name) => import(new URL(`../../Backend/build/${name}.js`, import.meta.url));
const model = async (name) => (await load(`models/${name}.model`)).default;

// A fixed sequence, so each run writes the same file.
let seed = 7;
const random = () => {
  seed = (seed * 1103515245 + 12345) % 2147483648;
  return seed / 2147483648;
};
const number = (max) => Math.floor(random() * max);
const some = (list, count) => Array.from({ length: count }, () => list[number(list.length)]);
const unique = (list) => [...new Set(list)];

const { anilistTasteFeatures } = await load('services/anilistTaste');
const { vndbTasteFeatures, vndbCast, vndbVnToDocument } = await load('services/searchVndb');
const { jitenDeckToDocument } = await load('services/searchJiten');
const { anilistCatalogueEntry } = await load('services/catalogue');
const { addToCatalogue, getPopularity } = await load('services/mediaCache');
const { parseEpisodeRange } = await load('services/anilistActivity');
const { normalizeVndbUserQuery, statusFromLabels } = await load('services/vndbUserList');
const { VN_GENRE_TAGS } = await load('services/vndbFilterPolicy');

const genres = ['Action', 'Comedy', 'Drama', 'Fantasy', 'Romance', 'Sci-Fi', 'Slice of Life', 'Hentai'];
const roles = ['Original Creator', 'Story & Art', 'Script (eps 1-3)', 'Script(ep 2) ', 'Director', 'Chief Director', 'Music', 'Director (OP)', null];
const studios = Array.from({ length: 9 }, (_, id) => ({ id, name: `Studio ${id}`, isAnimationStudio: id !== 4 }));
const person = (id) => ({ id, name: { full: `Staff ${id}` } });
const anilistItem = (id, type, format) => ({
  id, type, format, title: { native: `作品${id}`, romaji: random() < 0.5 ? `Sakuhin ${id}` : null, english: null },
  coverImage: { large: `https://s4.anilist.co/${id}.jpg` }, bannerImage: null, description: null, synonyms: [],
  episodes: 12, duration: 24, chapters: null, volumes: null, isAdult: false,
  startDate: { year: 2000 + number(25), month: 4, day: 1 }, endDate: { year: null, month: null, day: null },
  popularity: random() < 0.1 ? 100 : number(90000) + 500, averageScore: random() < 0.1 ? 0 : 50 + number(45),
  genres: unique(some(genres, 3)),
  tags: unique(some(Array.from({ length: 40 }, (_, index) => index), 9)).map((tag) => ({
    id: tag, name: `Tag ${tag}`, rank: random() < 0.05 ? null : 40 + number(60), category: tag === 3 ? 'Sexual Content' : 'Theme',
    isMediaSpoiler: random() < 0.1, isGeneralSpoiler: tag === 5, isAdult: tag === 6,
  })),
  staff: { edges: some(roles, 5).map((role) => ({ role, node: random() < 0.05 ? null : person(number(25)) })) },
  studios: { nodes: some(studios, 1) },
});

const vnTags = ['Drama', 'Romance', 'Utsuge', 'ADV', 'Multiple Endings', 'Time Travel', 'Robot Heroine', 'Mystery', 'Twins', 'Horror'];
const people = (prefix, count) => Array.from({ length: count }, (_, id) => ({ id: `${prefix}${id}`, name: `Person ${prefix}${id}` }));
const [writers, voices, makers] = [people('s', 20), people('s1', 20), people('p', 9)];
const vnItem = (id) => ({
  id: `v${id}`, olang: 'ja', titles: [{ lang: 'ja', title: `物語${id}`, latin: `Monogatari ${id}` }], aliases: [],
  released: `${1995 + number(30)}-01-01`, image: { url: `https://t.vndb.org/cv/${id}.jpg`, sexual: random() * 2 },
  votecount: 20 + number(3000), rating: Math.round((40 + random() * 50) * 10) / 10,
  tags: unique(some(vnTags, 8)).map((name) => ({
    id: `g${vnTags.indexOf(name) + 1}`, name, category: random() < 0.1 ? 'ero' : 'cont', rating: random() * 3.2, spoiler: random() * 2.2,
    lie: random() < 0.05,
  })),
  developers: some(makers, 1),
  staff: some(['scenario', 'director', 'music'], 4).map((role) => ({ ...some(writers, 1)[0], role })),
  va: Array.from({ length: 15 }, () => ({
    staff: some(voices, 1)[0],
    character: { vns: [{ id: `v${id}`, role: some(['main', 'primary', 'side', 'appears', 'other'], 1)[0] }, { id: 'v0', role: 'main' }] },
  })),
});

const anilist = [], vndb = [], entries = [];
for (const [kind, type, format, start, count] of [
  ['anime', 'ANIME', 'TV', 100, 45], ['manga', 'MANGA', 'MANGA', 200, 30], ['light-novel', 'MANGA', 'NOVEL', 300, 20], ['movie', 'ANIME', 'MOVIE', 400, 10],
]) {
  for (let id = start; id < start + count; id += 1) {
    const item = anilistItem(id, type, format);
    anilist.push([item, kind, anilistTasteFeatures(item)]);
    entries.push(anilistCatalogueEntry(item, kind, random() < 0.2 ? id - start : undefined));
  }
}
for (let id = 1; id <= 45; id += 1) {
  const vn = vnItem(id);
  const features = vndbTasteFeatures(vn, vndbCast(vn));
  vndb.push([vn, features]);
  const media = { ...vndbVnToDocument(vn, random() < 0.3), genres: features.tags.map((tag) => tag.name).filter((name) => VN_GENRE_TAGS.has(name)) };
  entries.push({ media, catalogue: 'vndb', votes: vn.votecount, rating: vn.rating, features, ...(id % 9 === 0 && { trending: id * 10 }) });
}
for (const [kind, mediaType, start] of [['book', 4, 500], ['tv show', 2, 600], ['game', 6, 700], ['movie', 3, 800]]) {
  for (let place = 0; place < 12; place += 1) {
    const deck = {
      deckId: start + place, mediaType, originalTitle: `題${start + place}`, releaseDate: `${1980 + number(40)}-05-05T00:00:00`,
      genres: unique([1 + number(17), 1 + number(17)]), links: [], aliases: [], difficultyRaw: random() < 0.1 ? -1 : random() * 5,
    };
    entries.push({ media: jitenDeckToDocument(deck, kind), catalogue: 'jiten', votes: 1_000_000 - place, rating: number(5) ? 50 + number(50) : null, ...(place < 4 && { trending: place }) });
  }
}
for (const entry of entries)
  if (entry.catalogue !== 'jiten') entry.media.jitenDifficulty = random() < 0.1 ? null : Math.round(random() * 500) / 100;
addToCatalogue(entries);

// The queries of the models. Only the logs have content.
const list = (value) => {
  const query = { then: (done, failed) => Promise.resolve(value).then(done, failed) };
  for (const name of ['select', 'sort', 'limit', 'lean', 'allowDiskUse']) query[name] = () => query;
  return query;
};
const { MediaBase } = await load('models/media.model');
const Log = await model('log');
let logs = [];
for (const name of ['vnTaste', 'anilistTaste', 'levelRecommendationDismissal', 'mediaReview', 'userMediaStatus']) {
  const found = await model(name);
  found.find = found.aggregate = () => list([]);
}
MediaBase.find = MediaBase.aggregate = () => list([]);
Log.distinct = async () => logs.map((log) => log.mediaId);
Log.find = () => list([]);
Log.aggregate = (stages) => {
  if (!stages.some((stage) => stage.$group?.minutes)) return list([]);
  const types = stages[0].$match.type.$in;
  return list(logs.filter((log) => types.includes(log.type)).map((log) => ({ _id: log.mediaId, minutes: log.time })).sort((a, b) => b.minutes - a.minutes));
};

const handlers = { ...(await load('controllers/browse.controller')), ...(await load('controllers/levelRecommendations.controller')) };
const call = (name, query, user) =>
  new Promise((resolve, reject) => {
    const res = { locals: { user }, status: () => res, json: (body) => resolve(JSON.parse(JSON.stringify(body))) };
    handlers[name]({ query: Object.fromEntries(new URLSearchParams(query)) }, res, reject);
  });
const user = (hidesAdult, readingXp = 0) => ({
  _id: 'user', roles: ['admin'], settings: { hideAdultFromSearch: hidesAdult }, stats: { readingXp, listeningXp: 0 },
});

const browse = [];
for (const query of [
  '', 'limit=48&page=2', 'types=vn,book&sort=rated', 'types=vn&sort=trending', 'sort=trending&types=anime,tv show', 'sort=easiest&limit=10',
  'sort=hardest&minJiten=4&maxJiten=2&types=manga', 'genres=Action,Drama', 'year=2005', 'year=1800&limit=5', 'sort=relevance&types=nothing',
  'minJiten=9&types=vn', 'page=0&limit=500', 'types=movie&limit=48',
]) {
  for (const hidesAdult of [false, true]) browse.push([`/media/browse?${query}`, hidesAdult, await call('browseMediaHandler', query, user(hidesAdult))]);
}
for (const query of ['', 'types=vn', 'types=book,game']) browse.push([`/media/browse/genres?${query}`, false, await call('browseGenresHandler', query, user(false))]);

const level = [];
for (const xp of [0, 5000, 400000, 90000000]) {
  for (const query of [
    '', 'limit=30', 'sort=popular', 'sort=easiest&limit=5', 'sort=hardest', 'types=vn,anime', 'genres=Drama,Action', 'shift=0.6&limit=30', 'shift=-9',
    'bonusMin=12', 'bonusMin=20&bonusMax=5&limit=30', 'bonusMax=0',
  ]) level.push([`/media-recommendations/level?${query}`, xp, await call('getLevelRecommendationsHandler', query, user(false, xp))]);
}

const taste = [];
for (const history of [
  [], [['vn', 'v3', 600], ['vn', 'v7', 30], ['anime', '101', 240]], [['anime', '105', 1000], ['manga', '203', 0], ['light-novel', '301', 5000], ['anime', '140', 24]],
]) {
  logs = history.map(([type, mediaId, time]) => ({ type, mediaId, time }));
  for (const query of [
    '', 'type=anime', 'type=manga&limit=30', 'type=light-novel&sort=popularity', 'type=anime&sort=rating&limit=5', 'type=anime&genres=Drama,Action',
    'type=vn&genres=Romance&minScore=6.5', 'type=anime&minScore=7.77',
  ]) taste.push([`/media-recommendations/taste?${query}`, logs, await call('getTasteRecommendationsHandler', query, user(false))]);
}

const progress = [
  ['watched episode', '5'], ['Watched episode', '12 - 14'], ['rewatched episode', '3'], ['watched episode', '9 - 2'], ['watched episode', '1 - 900'],
  ['watched episode', '1 - 500'], ['watched episode', '1 - 501'], ['completed', null], ['watched episode', ''], ['plans to watch', '3'],
  ['watched episode', 'x'], [null, '3'], ['watched episode', ' 7 - x'], ['watched episode', '4a'],
].map(([status, text]) => [status, text, parseEpisodeRange(status, text)]);
const users = [
  'u123', ' U45 ', 'https://vndb.org/u77/ulist', 'http://VNDB.org/U8', 'name_1-x', 'a', 'has space', 'x'.repeat(31), 'vndb.org/v5', 'u', 'uu', '猫猫', '', 'vndb.org/up/vndb.org/u6',
].map((text) => [text, normalizeVndbUserQuery(text)]);
const labels = [[], [1], [2, 1], [5, 3], [4, 3], [6, 2], [10], [5, 12]].map((ids) => [ids.map((id) => ({ id })), statusFromLabels(ids.map((id) => ({ id })))]);

const popularity = entries.map(({ media }) => [media.type, media.contentId, getPopularity(media.type, media.contentId)]);
const data = { entries, popularity, anilist, vndb, browse, level, taste, progress, users, labels };
const text = Object.entries(data).map(([name, rows]) => `${JSON.stringify(name)}:[\n${rows.map((row) => JSON.stringify(row)).join(',\n')}\n]`);
writeFileSync(new URL('fixtures/discovery.json', import.meta.url), `{${text.join(',\n')}}\n`);
process.exit(0);
